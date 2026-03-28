var express = require("express");
var router = express.Router();
let { validatedResult, CreateAnUserValidator, ModifyAnUserValidator } = require('../utils/validator')
let userModel = require("../schemas/users");
let roleModel = require("../schemas/roles");
let userController = require('../controllers/users')
let { CheckLogin, CheckRole } = require('../utils/authHandler')
let { sendImportedAccountMail } = require('../utils/mailHandler')
let multer = require('multer')
let XLSX = require('xlsx')
let crypto = require('crypto')
let fs = require('fs')

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024
  }
})

function generateRandomPassword(length) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*'
  const bytes = crypto.randomBytes(length)
  let password = ''
  for (let i = 0; i < length; i++) {
    password += charset[bytes[i] % charset.length]
  }
  return password
}

function parseImportRows(rows) {
  return rows
    .map(function (row, index) {
      let normalized = {}
      Object.keys(row).forEach(function (key) {
        normalized[String(key).trim().toLowerCase()] = row[key]
      })

      return {
        line: index + 2,
        username: String(normalized.username || '').trim(),
        email: String(normalized.email || '').trim().toLowerCase()
      }
    })
    .filter(function (row) {
      return row.username || row.email
    })
}

function readImportRows(req) {
  let workbook
  if (req.file && req.file.buffer) {
    workbook = XLSX.read(req.file.buffer, { type: 'buffer' })
  } else {
    let filePath = req.body.filePath
    if (!filePath) {
      throw new Error('Vui long gui file bang form-data key "file" hoac body.filePath')
    }
    if (!fs.existsSync(filePath)) {
      throw new Error('Khong tim thay file: ' + filePath)
    }
    workbook = XLSX.readFile(filePath)
  }

  let firstSheetName = workbook.SheetNames[0]
  if (!firstSheetName) {
    throw new Error('File khong co sheet du lieu')
  }

  let worksheet = workbook.Sheets[firstSheetName]
  let rows = XLSX.utils.sheet_to_json(worksheet, { defval: '' })
  return parseImportRows(rows)
}

router.get("/", CheckLogin,CheckRole("ADMIN", "USER"), async function (req, res, next) {
    let users = await userModel
      .find({ isDeleted: false })
    res.send(users);
  });

router.get("/:id", async function (req, res, next) {
  try {
    let result = await userModel
      .find({ _id: req.params.id, isDeleted: false })
    if (result.length > 0) {
      res.send(result);
    }
    else {
      res.status(404).send({ message: "id not found" });
    }
  } catch (error) {
    res.status(404).send({ message: "id not found" });
  }
});

router.post("/", CreateAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let newItem = await userController.CreateAnUser(
      req.body.username, req.body.password, req.body.email, req.body.role,
      req.body.fullName, req.body.avatarUrl, req.body.status, req.body.loginCount)
    res.send(newItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.post('/import', CheckLogin, CheckRole('ADMIN'), upload.single('file'), async function (req, res, next) {
  try {
    let rows = readImportRows(req)
    if (!rows.length) {
      return res.status(400).send({ message: 'File import khong co du lieu hop le' })
    }

    let userRole = await roleModel.findOne({
      isDeleted: false,
      name: { $regex: /^user$/i }
    })
    if (!userRole) {
      return res.status(400).send({ message: 'Khong tim thay role USER trong he thong' })
    }

    let created = []
    let skipped = []

    for (let row of rows) {
      if (!row.username || !row.email) {
        skipped.push({
          line: row.line,
          username: row.username,
          email: row.email,
          reason: 'Thieu username hoac email'
        })
        continue
      }

      let existed = await userModel.findOne({
        isDeleted: false,
        $or: [
          { username: row.username },
          { email: row.email }
        ]
      })
      if (existed) {
        skipped.push({
          line: row.line,
          username: row.username,
          email: row.email,
          reason: 'Username hoac email da ton tai'
        })
        continue
      }

      let plainPassword = generateRandomPassword(16)
      let newUser = await userController.CreateAnUser(
        row.username,
        plainPassword,
        row.email,
        userRole._id
      )

      let mailSent = true
      let mailError = null
      try {
        await sendImportedAccountMail(row.email, row.username, plainPassword)
      } catch (error) {
        mailSent = false
        mailError = error.message
      }

      created.push({
        line: row.line,
        id: newUser._id,
        username: row.username,
        email: row.email,
        role: 'USER',
        mailSent: mailSent,
        mailError: mailError
      })
    }

    res.send({
      message: 'Import users thanh cong',
      totalRows: rows.length,
      createdCount: created.length,
      skippedCount: skipped.length,
      created: created,
      skipped: skipped
    })
  } catch (err) {
    res.status(400).send({ message: err.message })
  }
});

router.put("/:id", ModifyAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });

    if (!updatedItem) return res.status(404).send({ message: "id not found" });

    let populated = await userModel
      .findById(updatedItem._id)
    res.send(populated);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.delete("/:id", async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );
    if (!updatedItem) {
      return res.status(404).send({ message: "id not found" });
    }
    res.send(updatedItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

module.exports = router;