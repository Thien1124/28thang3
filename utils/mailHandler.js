const nodemailer = require("nodemailer");


const transporter = nodemailer.createTransport({
    host: "sandbox.smtp.mailtrap.io",
    port: 2525,
    secure: false, // Use true for port 465, false for port 587
    auth: {
        user: "eafb36dbe29635",
        pass: "def38939400ed0",
    },
});

module.exports = {
    sendMail: async (to,url) => {
        const info = await transporter.sendMail({
            from: 'admin@haha.com',
            to: to,
            subject: "RESET PASSWORD REQUEST",
            text: "lick vo day de doi pass", // Plain-text version of the message
            html: "lick vo <a href="+url+">day</a> de doi pass", // HTML version of the message
        });

        console.log("Message sent:", info.messageId);
    },
    sendImportedAccountMail: async (to, username, plainPassword) => {
        const info = await transporter.sendMail({
            from: 'admin@haha.com',
            to: to,
            subject: 'TAI KHOAN MOI',
            text: 'Tai khoan cua ban da duoc tao. Username: ' + username + ' - Password tam: ' + plainPassword,
            html: '<p>Tai khoan cua ban da duoc tao.</p>' +
                '<p><b>Username:</b> ' + username + '</p>' +
                '<p><b>Password tam:</b> ' + plainPassword + '</p>' +
                '<p>Vui long dang nhap va doi mat khau ngay.</p>'
        });

        console.log("Message sent:", info.messageId);
    }
}