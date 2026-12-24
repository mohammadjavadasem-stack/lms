import crypto from 'crypto';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const privateB64 = Buffer.from(privateKey).toString('base64');
const publicB64 = Buffer.from(publicKey).toString('base64');
const otpPepper = crypto.randomBytes(32).toString('hex');
const recordingMasterKey = crypto.randomBytes(32).toString('hex');

console.log('\n# مقادیر زیر را در فایل .env خود کپی و جایگزین کنید:\n');
console.log(`JWT_PRIVATE_KEY_BASE64=${privateB64}`);
console.log(`JWT_PUBLIC_KEY_BASE64=${publicB64}`);
console.log(`OTP_SECRET_PEPPER=${otpPepper}`);
console.log(`RECORDING_MASTER_KEY_HEX=${recordingMasterKey}\n`);
