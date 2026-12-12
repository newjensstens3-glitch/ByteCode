# Troubleshooting: `Error: Could not locate the bindings file` (better-sqlite3)

Wenn beim Start Folgendes erscheint:

```
Error: Could not locate the bindings file. Tried:
 → ...\node_modules\better-sqlite3\build\Release\better_sqlite3.node
 → ...
```

fehlt die kompilierte native Binary von `better-sqlite3`. Das ist **kein** Code-Fehler in
ByteCode, sondern ein Installationsproblem: `better-sqlite3` ist ein natives Modul und wird pro
Node-Version, Plattform und CPU-Architektur kompiliert. Der Fehlerpfad
`.../lib/binding/node-v137-win32-x64/` zeigt auf Node 24 (ABI 137).

Wichtig: `better-sqlite3` liefert pro Release nur für bestimmte Node-ABIs fertige Binaries
(Prebuilds) aus. Fehlt für die laufende Node-Version ein Prebuild, fällt die Installation auf
`node-gyp rebuild` zurück — und das braucht unter Windows Visual Studio mit dem Workload
„Desktop development with C++". Das ist die häufigste Ursache für den Fehler.

## Zuerst: welche Version läuft hier?

```bash
node -v                                  # z. B. v24.22.1  -> ABI 137
node -p "process.versions.modules"       # ABI-Nummer
npm ls better-sqlite3
```

## Lösung 1 — Paket mit Prebuild für die laufende Node-Version (empfohlen)

Für Node 24 (ABI 137) liefert erst `better-sqlite3` >= 12 fertige Binaries. Ein Upgrade erspart
die komplette Build-Toolchain:

```bash
cd %APPDATA%\npm\node_modules\bytecode-c2
npm install better-sqlite3@^12.4.1
npm ls better-sqlite3
```

Im Repo ist diese Anhebung seit v1.1.3 fest eingetragen (`package.json` und
`server/package.json`).`, also reicht in der Regel:

```bash
npm install -g bytecode-c2@latest
```

## Lösung 2 — Version prüfen, die wirklich ein Prebuild hat

Ob es für deine Node-Version ein Binary gibt, siehst du direkt beim Download-Versuch:

```bash
npx prebuild-install --verbose --target $(node -p "process.versions.node") --runtime node
```

Kommt hier `No prebuilt binaries found`, ist die Node-Version zu neu für die installierte
`better-sqlite3`-Version — dann Lösung 1, oder auf eine Node-LTS-Version wechseln, für die es
Prebuilds gibt.

## Lösung 3 — Node-Version wechseln

Die einfachste Variante, wenn du bei der alten `better-sqlite3`-Version bleiben musst: eine
Node-Version verwenden, für die ein Prebuild existiert, z. B. Node 20 oder 22 (LTS):

```bash
nvm install 22
nvm use 22
npm install -g bytecode-c2@latest
```

Mit `nvm`/`fnm` gilt: nach jedem `use` einmal `npm rebuild better-sqlite3` ausführen, denn die
Binary ist an die ABI gebunden — bei wechselnder Node-Version passt die alte Binary nicht mehr.

## Lösung 4 — selbst kompilieren (nur wenn keine Prebuild-Lösung möglich ist)

```bash
npm rebuild better-sqlite3 --build-from-source
```

Wenn das mit `Could not find any Visual Studio installation to use` abbricht, fehlt der Compiler:

```bash
winget install Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --quiet"
```

Visual Studio 2017 reicht für Node 24 **nicht** (nur bis Node 21) — node-gyp sucht ab Node 22
nach VS2019 oder neuer. Python ist ebenfalls nötig, meist vorhanden.

## Lösung 5 — sauber neu installieren

```bash
npm uninstall -g bytecode-c2
npm cache clean --force
npm install -g bytecode-c2@latest
```

Bei einer lokalen Entwicklungsumgebung:

```bash
rm -rf node_modules server/node_modules
npm run install-all
```

## Was ByteCode zusätzlich abfängt

* `server/src/config/db.js` öffnet die Datenbank lazy über einen Proxy: fehlt die Binary oder
  passt sie nicht zur ABI, bricht der Prozess nicht mehr im Modul-Load mit einem rohen
  `bindings.js`-Stacktrace ab, sondern meldet verständlich (`SQLITE_BINDING_MISSING`) was zu tun ist.
* `bin/bytecode.js` prüft vor dem Serverstart, ob `require('better-sqlite3')` lädt, und startet
  andernfalls mit einer klaren Meldung (Node-Version, ABI, Suchpfad, Befehlsblock) nicht.

## Docker

Im Container tritt das Problem nicht auf, weil `npm install` inklusive Build-Schritt im Image
läuft:

```bash
docker-compose up -d --build
```
