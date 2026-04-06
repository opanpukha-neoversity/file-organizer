# file-organizer

## Installation

```bash
npm install
```

## Commands

### Scan directory

```bash
node file-organizer.js scan /path/to/directory
npm run scan -- /path/to/directory
```

### Find duplicates

```bash
node file-organizer.js duplicates /path/to/directory
npm run duplicates -- /path/to/directory
```

### Organize files

```bash
node file-organizer.js organize /source/directory --output /target/directory
npm run organize -- /source/directory --output /target/directory
```

### Cleanup old files

Dry run:

```bash
node file-organizer.js cleanup /path/to/directory --older-than 90
npm run cleanup -- /path/to/directory --older-than 90
```

Delete with confirmation:

```bash
node file-organizer.js cleanup /path/to/directory --older-than 90 --confirm
npm run cleanup -- /path/to/directory --older-than 90 --confirm
```
