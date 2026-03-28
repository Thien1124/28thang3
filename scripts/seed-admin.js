const mongoose = require('mongoose')
const roleModel = require('../schemas/roles')
const userModel = require('../schemas/users')

const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/NNPTUD-C4?replicaSet=rs0'

const ADMIN_ROLE_NAME = 'ADMIN'
const USER_ROLE_NAME = 'USER'

const adminConfig = {
  username: process.env.ADMIN_USERNAME || 'admin01',
  email: (process.env.ADMIN_EMAIL || 'admin01@haha.com').toLowerCase(),
  password: process.env.ADMIN_PASSWORD || 'Admin@1234',
  fullName: process.env.ADMIN_FULL_NAME || 'Administrator'
}

async function ensureRole(name, description) {
  let role = await roleModel.findOne({ name: name })
  if (!role) {
    role = new roleModel({ name: name, description: description, isDeleted: false })
    await role.save()
    return { role: role, created: true }
  }

  let changed = false
  if (role.isDeleted) {
    role.isDeleted = false
    changed = true
  }
  if (!role.description) {
    role.description = description
    changed = true
  }
  if (changed) {
    await role.save()
  }
  return { role: role, created: false }
}

async function ensureAdminUser(adminRoleId) {
  let user = await userModel.findOne({
    $or: [
      { username: adminConfig.username },
      { email: adminConfig.email }
    ]
  })

  if (!user) {
    user = new userModel({
      username: adminConfig.username,
      email: adminConfig.email,
      password: adminConfig.password,
      role: adminRoleId,
      fullName: adminConfig.fullName,
      status: true,
      loginCount: 0,
      isDeleted: false
    })
    await user.save()
    return { user: user, created: true, passwordReset: true }
  }

  let changed = false
  let passwordReset = false

  if (user.role?.toString() !== adminRoleId.toString()) {
    user.role = adminRoleId
    changed = true
  }
  if (user.isDeleted) {
    user.isDeleted = false
    changed = true
  }
  if (!user.status) {
    user.status = true
    changed = true
  }

  if (process.env.RESET_ADMIN_PASSWORD === 'true') {
    user.password = adminConfig.password
    changed = true
    passwordReset = true
  }

  if (changed) {
    await user.save()
  }

  return { user: user, created: false, passwordReset: passwordReset }
}

async function seed() {
  await mongoose.connect(mongoUri)

  const adminRoleResult = await ensureRole(ADMIN_ROLE_NAME, 'System administrator')
  const userRoleResult = await ensureRole(USER_ROLE_NAME, 'Default user role')
  const adminUserResult = await ensureAdminUser(adminRoleResult.role._id)

  console.log('Seed completed')
  console.log('Mongo URI:', mongoUri)
  console.log('ADMIN role:', adminRoleResult.created ? 'created' : 'exists', '-', adminRoleResult.role._id.toString())
  console.log('USER role:', userRoleResult.created ? 'created' : 'exists', '-', userRoleResult.role._id.toString())
  console.log('Admin user:', adminUserResult.created ? 'created' : 'exists', '-', adminUserResult.user.username)
  console.log('Admin email:', adminUserResult.user.email)
  console.log('Password reset:', adminUserResult.passwordReset ? 'yes' : 'no')
}

seed()
  .catch(function (error) {
    console.error('Seed failed:', error.message)
    process.exitCode = 1
  })
  .finally(async function () {
    await mongoose.disconnect()
  })
