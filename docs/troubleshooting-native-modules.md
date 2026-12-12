# Troubleshooting: `Error: Could not locate the bindings file` (better-sqlite3)

Wenn beim Start Folgendes erscheint:

```
Error: Could not locate the bindings file. Tried:
 → ...\node_modules\better-sqlite3\build\Release\better_sqlite3.node
 → ...
```

dann fehlt die kompilierte native Binary von `better-sqlite3`. Das ist **kein** Code-Fehler in
ByteCode, sondern ein Installationsproblem: `better-sqlite3` ist ein natives Modul und wird pro
Node-Version, Plattform und CPU-Architektur kompiliert. Der Fehlerpfad
`.../lib/binding/node-v137-win32-x64/` zeigt dabei auf Node 24 (ABI 137).

## Ursachen

1. Global installiert unter einem Node, mit dem noch kein Build gelaufen ist
   (`npm install -g bytecode-c2`, Binary nie erzeugt).
2. Zwischen Installation und Start wurde die Node-Version gewechselt (z. B. `nvm use`,
   Node-Update). Die vorhandene Binary passt dann nicht mehr zur ABI.
3. Fehlende Build-Toolchain, wenn kein fertiges Prebuild-Binary geladen werden konnte
   (Windows: Visual Studio Build Tools + Python).

## Lösung 1 — Binary für die aktuelle Node-Version neu bauen (empfohlen)

Im Ordner, in dem `better-sqlite3` liegt:

```bash
# globale Installation
cd %APPDATA%\npm\node_modules\bytecode-c2
npm rebuild better-sqlite3

# npx / lokale Installation
npm rebuild better-sqlite3
```

Prüfen, ob die Binary jetzt existiert:

```bash
node -e "const D=require('better-sqlite3'); const d=new D(':memory:'); console.log('ok', d.prepare('select sqlite_version() v').get())"
```

Kommt hier `ok` zurück, startet der Server wieder.

## Lösung 2 — sauber neu installieren

```bash
npm uninstall -g bytecode-c2
npm cache clean --force
npm install -g bytecode-c2
```

Bei einer lokalen Entwicklungsumgebung:

```bash
rm -rf node_modules server/node_modules
npm run install-all
```

Auf Windows vorher `node -v` prüfen: die Binaries müssen zu dieser Version passen.

## Lösung 3 — passendes Prebuild erzwingen

```bash
npm rebuild better-sqlite3 --build-from-source
```

Wenn das mit einem Compiler-Fehler abbricht, fehlen die Build-Tools:

```bash
npm install -g windows-build-tools   # oder "Desktop development with C++" in VS Build Tools
```

## Lösung 4 — Node-Version wechseln statt wechseln zur falschen

Wenn du `nvm`/`fnm` benutzt: nach jedem `use` einmal `npm rebuild better-sqlite3` ausführen,
oder gleich eine Node-Version verwenden, mit der die Installation erstellt wurde.

## Was ByteCode zusätzlich abfängt

Seit dem Umbau von `server/src/config/db.js` startet der Server nicht mehr hart ab, wenn die
Binary fehlt: die Datenbank wird lazy und mit klarer Fehlermeldung geladen, und der Server läuft
im API-only-Modus weiter, statt mit einem Stacktrace zu beenden.

## Docker

Im Container ist das Problem nicht vorhanden, weil dort `npm install` inklusive Build-Schritt im
Image läuft:

```bash
docker-compose up -d --build
```
