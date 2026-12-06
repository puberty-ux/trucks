// Sets the version, signing key, file permissions and our own Java code on the generated Android project.
const fs = require('fs');
const path = require('path');

const app = path.join(__dirname, 'android', 'app');
const code = parseInt(process.env.VERSION_CODE || '1', 10);

let gradle = fs.readFileSync(path.join(app, 'build.gradle'), 'utf8');
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${code}`).replace(/versionName\s+"[^"]*"/, `versionName "1.0.${code}"`);
gradle += `
android {
    signingConfigs {
        release {
            storeFile file(System.getenv("TP_KS"))
            storePassword System.getenv("TP_KS_PASS")
            keyAlias "tractor"
            keyPassword System.getenv("TP_KS_PASS")
            storeType "pkcs12"
            enableV1Signing true
            enableV2Signing true
            enableV3Signing true
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
        }
    }
}
`;
fs.writeFileSync(path.join(app, 'build.gradle'), gradle);

const mf = path.join(app, 'src', 'main', 'AndroidManifest.xml');
let xml = fs.readFileSync(mf, 'utf8');
const perms = [
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.VIBRATE" />',
].filter(p => !xml.includes(p.split('"')[1]));
xml = xml.replace('</manifest>', `    ${perms.join('\n    ')}\n</manifest>`);
if (!xml.includes('requestLegacyExternalStorage')) xml = xml.replace('<application', '<application android:requestLegacyExternalStorage="true"');
fs.writeFileSync(mf, xml);
// Android 7.0 or newer: some phones refuse to install packages that still claim Android 5 support.
const vars = path.join(__dirname, 'android', 'variables.gradle');
if (fs.existsSync(vars)) fs.writeFileSync(vars, fs.readFileSync(vars, 'utf8').replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = 24'));
// Folder and file pickers for backups (TractorFilesPlugin) and the activity that registers it.
const javaDir = path.join(app, 'src', 'main', 'java', 'af', 'tractorparts', 'app');
fs.mkdirSync(javaDir, { recursive: true });
for (const f of fs.readdirSync(path.join(__dirname, 'native')).filter(n => n.endsWith('.java'))) {
  fs.copyFileSync(path.join(__dirname, 'native', f), path.join(javaDir, f));
}
console.log(`android-setup: versionCode ${code}`);
