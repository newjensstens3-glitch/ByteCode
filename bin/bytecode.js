#!/usr/bin/env node

const { Command } = require('commander');
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');
const pkg = require('../package.json');

const program = new Command();

program
  .name('bytecode-c2')
  .description('ByteCode Tactical C2 CLI')
  .version(pkg.version);

const sleep = (ms) => new Promise(res => setTimeout(res, ms));

/**
 * better-sqlite3 is a native module: its prebuilt binary must match the running
 * Node ABI (e.g. node-v137 = Node 24). A global install done under another Node
 * version — or an install whose binary was never built — makes the server die with
 * "Error: Could not locate the bindings file".
 *
 * We detect that here, repair it once by rebuilding, and refuse to start with a
 * readable message if the repair is not possible.
 */
function ensureNativeDeps() {
  const serverDir = path.join(__dirname, '..', 'server');
  const target = path.join(serverDir, 'node_modules', 'better-sqlite3');
  const searchDir = fs.existsSync(target) ? serverDir : path.join(__dirname, '..');

  const probe = spawnSync(
    process.execPath,
    ['-e', "require('better-sqlite3'); console.log('ok')"],
    { cwd: searchDir, encoding: 'utf8' }
  );

  if (probe.status === 0) return true;

  const detail = (probe.stderr || probe.stdout || '').split('\n').find(l => l.includes('bindings') || l.includes('Cannot find')) || '';
  console.log('  \x1b[33m[!]\x1b[0m better-sqlite3 native binding missing — attempting repair...');
  if (detail) console.log(`  \x1b[90m    ${detail.trim()}\x1b[0m`);

  const rebuild = spawnSync('npm', ['rebuild', 'better-sqlite3'], {
    cwd: searchDir,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });

  const verify = spawnSync(
    process.execPath,
    ['-e', "require('better-sqlite3'); console.log('ok')"],
    { cwd: searchDir, encoding: 'utf8' }
  );

  if (verify.status === 0) {
    console.log('  \x1b[32m[+]\x1b[0m better-sqlite3 repaired and loaded.\n');
    return true;
  }

  console.log('');
  console.log('  \x1b[31m══════════════════════════════════════════════════════════════════════\x1b[0m');
  console.log('  \x1b[1m\x1b[31m[ERROR]\x1b[0m better-sqlite3 could not be loaded — the server cannot start.');
  console.log('  \x1b[31m══════════════════════════════════════════════════════════════════════\x1b[0m');
  console.log('');
  console.log(`  Current runtime: \x1b[36mNode ${process.version}\x1b[0m (ABI ${process.versions.modules}) · ${process.platform}/${process.arch}`);
  console.log(`  Looked in:       \x1b[90m${searchDir}\x1b[0m`);
  console.log('');
  console.log('  Aber: die Nodes bin mall my inter bindings.');
  console.log('  Heißt konkret: die natives Binary passt nicht zur gelaufenen Node-Version.');
  console.log('');
  console.log('  [1mLösung:[0m Programm in einem Terminal starten und ausführen:');
  console.log('');
  console.log(`      cd "${searchDir}"`);
  console.log('      npm rebuild better-sqlite3');
  console.log('      bytecode-c2 start');
  console.log('');
  console.log('  Hilft das nicht, die Programmiersprache Node neu installieren');
  console.log('  (gleiche Version) oder die Node-Version auf die der Installation wechseln.');
  console.log('');
  console.log('  Details: docs/troubleshooting-native-modules.md');
  console.log('');
  return false;
}

async function glitchIntro() {
  const frames = [
    '█▓▒░ BYTEC0D3 ░▒▓█',
    '▓▒░ B¥TΞC0DΞ ░▒▓',
    '▒░ B?T#C0@E ░▒',
    '░ B T E C O D E ░',
    '  BYTECODE  ',
  ];

  const subFrames = [
    '[ TACTICAL // C2 ]',
    '[ TACT1CAL // C2 ]',
    '[ TACTICAL // C? ]',
    '[ TACTICAL // C2 ]',
  ];

  // Clear screen for cleaner effect
  process.stdout.write('\x1b[2J\x1b[0f');

  // Glitch phase
  for (let i = 0; i < frames.length; i++) {
    process.stdout.write('\x1b[36m'); // cyan
    process.stdout.write(`\r${frames[i].padStart(40)}\n`);
    process.stdout.write(`\r${subFrames[i % subFrames.length].padStart(40)}\n`);
    process.stdout.write('\x1b[0m');
    await sleep(120);
    process.stdout.write('\x1b[2A'); // move cursor up 2 lines
  }

  // Resolve into final clean banner
  process.stdout.write('\x1b[36m');
  console.log('  ╔══════════════════════════════════════╗');
  console.log('  ║          BYTECODE SYSTEM            ║');
  console.log('  ║     TACTICAL COMMAND INTERFACE      ║');
  console.log('  ╚══════════════════════════════════════╝');
  process.stdout.write('\x1b[0m');

  // Subtle system line
  console.log('\x1b[90m  [SYS] Signal stabilized...\x1b[0m\n');
}

program
  .command('start')
  .description('Start the ByteCode C2 Server and Dashboard')
  .option('-p, --port <number>', 'Port to run the server on', '3001')
  .action(async (options) => {
    await glitchIntro();

    console.log('  \x1b[1m\x1b[32m[+]\x1b[0m Initializing Tactical C2 Infrastructure...');
    console.log('  \x1b[36m[+]\x1b[0m Traffic Encryption:  AES-256-GCM ACTIVE');
    console.log('  \x1b[36m[+]\x1b[0m Operational Masking: ENABLED');

    // Fail fast (with a readable message) instead of crashing on a raw bindings trace
    if (!ensureNativeDeps()) {
      process.exit(1);
    }

    const serverPath = path.join(__dirname, '../server/src/index.js');
    const distPath = path.join(__dirname, '../dashboard/dist');
    const env = { ...process.env, PORT: options.port };

    // Check if dashboard needs building
    if (!fs.existsSync(path.join(distPath, 'index.html'))) {
      const dashboardDir = path.join(__dirname, '../dashboard');
      const vitePath = path.join(dashboardDir, 'node_modules', 'vite', 'bin', 'vite.js');

      if (fs.existsSync(vitePath)) {
        // Source install — dashboard source + deps available, build with vite directly
        console.log('  \x1b[33m[!]\x1b[0m Dashboard build missing. Initiating build sequence...');
        try {
          const buildProcess = spawn(process.execPath, [vitePath, 'build'], {
            cwd: dashboardDir,
            stdio: 'inherit'
          });

          await new Promise((resolve, reject) => {
            buildProcess.on('close', (code) => {
              if (code === 0) resolve();
              else reject(new Error(`Build failed with code ${code}`));
            });
          });
          console.log('  \x1b[32m[+]\x1b[0m Dashboard build completed successfully.\n');
        } catch (err) {
          console.log('  \x1b[31m[!]\x1b[0m Dashboard build failed. Server will run in API-only mode.');
        }
      } else {
        console.log('  \x1b[31m[!]\x1b[0m Dashboard assets not found. Server will run in API-only mode.');
        console.log('  \x1b[90m    Run from project source with dashboard dependencies installed to enable the UI.\x1b[0m');
      }
    }

    const server = spawn('node', [serverPath], {
      stdio: 'inherit',
      env
    });

    server.on('close', (code) => {
      console.log(`\n  🛑 Server exited with code ${code}`);
    });

    process.on('SIGINT', () => {
      console.log('\n  👋 Shutting down...');
      server.kill();
      process.exit();
    });
  });

program.parse();
