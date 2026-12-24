const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Arch } = require('electron-builder');
const { setExecutableUuid } = require('./macos-executable-uuid.cjs');
const { verifyPackagedAppContents } = require('./packaged-app-contents.cjs');

module.exports = async (context) => {
  const { appInfo } = context.packager;
  const contentsPath = path.join(context.appOutDir, `${appInfo.productFilename}.app`, 'Contents');
  const resourcesPath = context.electronPlatformName === 'darwin'
    ? path.join(contentsPath, 'Resources')
    : path.join(context.appOutDir, 'resources');
  const { readBinaryArchitecture } = await import('./binary-architecture.mjs');
  verifyPackagedAppContents(resourcesPath, { platform: context.electronPlatformName, arch: Arch[context.arch] }, readBinaryArchitecture);
  if (['darwin','win32'].includes(context.electronPlatformName)) {
    const dest = path.join(resourcesPath,'vivi-cua','node_modules');
    fs.cpSync(path.join(__dirname,'cua','node_modules'),dest,{recursive:true,dereference:true});
    const binaries = fs.readdirSync(dest,{recursive:true}).filter(file=>/\.(node|dll|dylib)$/.test(file));
    if (!binaries.some(f=>f.endsWith('.node')) || !binaries.some(f=>/\.(dll|dylib)$/.test(f))) throw new Error('Missing Computer Use native runtime');
    for (const file of binaries) {
      const binary = path.join(dest,file);
      if (context.electronPlatformName === 'darwin') {
        // The driver ships universal Mach-O binaries alongside a single-architecture N-API runtime.
        execFileSync('lipo', [binary, '-verify_arch', context.arch === Arch.arm64 ? 'arm64' : 'x86_64']);
      } else if (readBinaryArchitecture(binary,'win32') !== Arch[context.arch]) {
        throw new Error('Wrong Computer Use binary: '+file);
      }
    }
    if (process.platform === context.electronPlatformName && process.arch === Arch[context.arch]) {
      execFileSync(process.execPath, ['--input-type=module', '-e',
        "import { CuaDriver } from '@trycua/cua-driver'; await CuaDriver.create(undefined); process.exit(0);"],
        {cwd:path.dirname(dest),timeout:30000,stdio:'inherit'});
    }
  }
  // Directory builds can omit the cache configuration required by electron-updater.
  const config = path.join(resourcesPath, 'app-update.yml');
  if (['darwin', 'win32'].includes(context.electronPlatformName) && !fs.existsSync(config)) {
    fs.writeFileSync(config, 'updaterCacheDirName: vivichamber-updater\n');
  }
  if (context.electronPlatformName !== 'darwin') return;
  require('./build-mac-vibrancy.cjs')(resourcesPath, Arch[context.arch]);

  const executablePath = path.join(contentsPath, 'MacOS', appInfo.productFilename);
  setExecutableUuid(executablePath, appInfo.id);
  if (context.arch === Arch.arm64) {
    execFileSync('codesign', ['--force', '--sign', '-', executablePath], { stdio: 'inherit' });
  }

  const iconsDir = process.env.OPENCHAMBER_DESKTOP_CHANNEL === 'canary' ? 'icons-canary' : 'icons';
  const sourceAssetsPath = path.join(__dirname, '..', 'resources', iconsDir, 'Assets.car');

  if (!fs.existsSync(sourceAssetsPath)) {
    throw new Error(`Missing compiled app icon asset catalog at ${sourceAssetsPath}`);
  }

  fs.copyFileSync(sourceAssetsPath, path.join(resourcesPath, 'Assets.car'));

  const agentsPath = path.join(contentsPath, 'Library', 'LaunchAgents');
  fs.mkdirSync(agentsPath, { recursive: true });
  fs.writeFileSync(path.join(agentsPath, `${appInfo.id}.server.plist`), serverAgentPlist(appInfo));
};

const xml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const serverAgentPlist = (appInfo) => {
  const helper = `${appInfo.productFilename} Helper`;
  const bootstrap = "import(require('node:path').join(process.execPath, '../../../../..', 'Resources/app.asar/dist-bundle/agent.mjs'))";
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${xml(appInfo.id)}.server</string>
  <key>BundleProgram</key>
  <string>Contents/Frameworks/${xml(helper)}.app/Contents/MacOS/${xml(helper)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(helper)}</string>
    <string>--title=OpenChamber Server</string>
    <string>-e</string>
    <string>${xml(bootstrap)}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>ELECTRON_RUN_AS_NODE</key>
    <string>1</string>
  </dict>
  <key>AssociatedBundleIdentifiers</key>
  <array>
    <string>${xml(appInfo.id)}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>AbandonProcessGroup</key>
  <true/>
</dict>
</plist>
`;
};
