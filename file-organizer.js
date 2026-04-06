import path from 'path';
import {Scanner} from './lib/scanner.js';
import {DuplicateFinder} from './lib/duplicates.js';
import {Organizer} from './lib/organizer.js';
import {Cleanup} from './lib/cleanup.js';
import {drawProgressBar, formatDaysAgo, formatSize, truncateMiddle} from './lib/utils.js';

const [, , command, targetPath, ...args] = process.argv;

function getOptionValue(argsList, optionName) {
    const index = argsList.indexOf(optionName);
    if (index === -1) return null;
    return argsList[index + 1] ?? null;
}

function hasFlag(argsList, flagName) {
    return argsList.includes(flagName);
}

function showUsage() {
    console.log(`
Usage:
  node file-organizer.js scan <directory>
  node file-organizer.js duplicates <directory>
  node file-organizer.js organize <source-directory> --output <target-directory>
  node file-organizer.js cleanup <directory> --older-than <days> [--confirm]
  `);
}

function printDivider() {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

function printScanResults(data) {
    console.log('\n📊 Scan Results:');
    printDivider();
    console.log(`Total files: ${data.totalFiles}`);
    console.log(`Total size: ${formatSize(data.totalSize)}`);

    console.log('\nBy File Type:');
    const sortedExtensions = Object.entries(data.filesByExtensions)
        .sort((a, b) => b[1].count - a[1].count);

    for (const [ext, info] of sortedExtensions) {
        console.log(`  ${ext.padEnd(8)} ${String(info.count).padStart(4)} files   ${formatSize(info.totalSize)}`);
    }

    console.log('\nFile Age:');
    console.log(`  Last 7 days:    ${data.filesByDate.last7Days} files`);
    console.log(`  Last 30 days:   ${data.filesByDate.last30Days} files`);
    console.log(`  Older than 90:  ${data.filesByDate.olderThan90Days} files`);

    console.log('\nLargest files:');
    data.largestFiles.forEach((file, index) => {
        console.log(`  ${index + 1}. ${truncateMiddle(path.basename(file.path), 28).padEnd(30)} ${formatSize(file.size)}`);
    });

    if (data.oldest) {
        console.log(`\nOldest file: ${path.basename(data.oldest.path)} (modified ${formatDaysAgo(data.oldest.mtime)} days ago)`);
    }
}

function printDuplicatesResults(result) {
    console.log(`\nFound ${result.duplicateGroups.length} duplicate groups (${formatSize(result.totalWastedSpace)} wasted):`);
    result.duplicateGroups.forEach((group, index) => {
        console.log('');
        printDivider();
        console.log(`Group ${index + 1} (${group.copies} copies, ${formatSize(group.fileSize)} each):`);
        console.log(`  SHA-256: ${group.hash.slice(0, 16)}...`);
        console.log('');
        for (const file of group.files) {
            console.log(`  📄 ${file.path}`);
        }
        console.log(`\n  Wasted space: ${formatSize(group.wastedSpace)}`);
    });
    console.log('');
    printDivider();
    console.log(`💾 Total wasted space: ${formatSize(result.totalWastedSpace)}`);
}

function printOrganizeSummary(summary, outputPath) {
    console.log('\n✅ Organization complete!\n');
    console.log('Summary:');
    for (const [category, count] of Object.entries(summary.byCategory)) {
        console.log(`  ${category.padEnd(10)} ${String(count).padStart(4)} files → ${path.join(outputPath, category)}/`);
    }
    console.log(`\nTotal copied: ${summary.totalCopied} files (${formatSize(summary.totalSize)})`);
}

function printCleanupResults(result) {
    console.log(`\nFound ${result.totalFiles} files to delete:\n`);
    printDivider();

    const preview = result.files.slice(0, 10);
    for (const file of preview) {
        console.log(path.basename(file.path));
        console.log(`  Size: ${formatSize(file.size)}`);
        console.log(`  Modified: ${file.daysOld} days ago (${file.mtime.toISOString().slice(0, 10)})\n`);
    }

    if (result.files.length > preview.length) {
        console.log(`... (${result.files.length - preview.length} more files)`);
        printDivider();
    }

    console.log(`\nTotal: ${result.totalFiles} files (${formatSize(result.totalSize)})`);

    if (!result.confirm) {
        console.log('\n⚠️  DRY RUN MODE: No files were deleted.');
        console.log('To actually delete these files, run with --confirm flag.');
        return;
    }

    console.log(`\n✅ Cleanup complete!`);
    console.log(`Deleted: ${result.deletedFiles} files (${formatSize(result.freedSpace)} freed)`);
}

try {
    if (!command) {
        console.error('❌ No command provided.');
        showUsage();
        process.exit(1);
    }

    switch (command) {
        case 'scan': {
            if (!targetPath) {
                console.error('❌ Missing directory path for scan.');
                showUsage();
                process.exit(1);
            }

            const scanner = new Scanner(targetPath);
            let processed = 0;

            scanner.on('scan-start', ({directory}) => {
                console.log(`📂 Scanning: ${directory}`);
            });

            scanner.on('file-found', () => {
                processed += 1;
                process.stdout.write(`\rProcessing... ${processed} files`);
            });

            const data = await scanner.scan();
            process.stdout.write('\n');
            printScanResults(data);
            break;
        }

        case 'duplicates': {
            if (!targetPath) {
                console.error('❌ Missing directory path for duplicates.');
                showUsage();
                process.exit(1);
            }

            const finder = new DuplicateFinder(targetPath);
            let processed = 0;

            finder.on('scan-start', ({directory}) => {
                console.log(`🔍 Searching for duplicates in: ${directory}`);
            });
            finder.on('file-processed', () => {
                processed += 1;
                process.stdout.write(`\rCalculating hashes... ${processed} files`);
            });

            const result = await finder.scan();
            process.stdout.write('\n');
            printDuplicatesResults(result);
            break;
        }

        case 'organize': {
            const outputPath = getOptionValue(args, '--output');

            if (!targetPath) {
                console.error('❌ Missing source directory for organize.');
                showUsage();
                process.exit(1);
            }
            if (!outputPath) {
                console.error('❌ Missing --output option for organize.');
                showUsage();
                process.exit(1);
            }

            const organizer = new Organizer(targetPath, outputPath);
            let copied = 0;
            let createdDirsShown = false;

            organizer.on('organize-start', ({sourceDir, outputDir}) => {
                console.log(`📦 Organizing: ${sourceDir}`);
                console.log(`Target: ${outputDir}\n`);
                console.log('Creating folders...');
            });
            organizer.on('directory-created', ({category}) => {
                console.log(`  ✓ ${category}/`);
                createdDirsShown = true;
            });
            organizer.on('copy-complete', () => {
                copied += 1;
                if (createdDirsShown) {
                    process.stdout.write(`\rCopying files... ${copied}`);
                }
            });
            organizer.on('copy-error', ({path: failedPath, error}) => {
                console.error(`\n❌ Copy error for ${failedPath}: ${error.message}`);
            });

            const summary = await organizer.organize();
            process.stdout.write('\n');
            printOrganizeSummary(summary, outputPath);
            break;
        }

        case 'cleanup': {
            const olderThan = getOptionValue(args, '--older-than');
            const confirm = hasFlag(args, '--confirm');

            if (!targetPath) {
                console.error('❌ Missing directory path for cleanup.');
                showUsage();
                process.exit(1);
            }
            if (!olderThan) {
                console.error('❌ Missing --older-than option for cleanup.');
                showUsage();
                process.exit(1);
            }

            const olderThanDays = Number(olderThan);
            if (Number.isNaN(olderThanDays) || olderThanDays <= 0) {
                console.error('❌ --older-than must be a positive number.');
                process.exit(1);
            }

            const cleanup = new Cleanup(targetPath, olderThanDays, confirm);
            let found = 0;
            let deleted = 0;

            cleanup.on('cleanup-start', ({directory, olderThanDays: days}) => {
                console.log(`🧹 Cleanup: ${directory}`);
                console.log(`Looking for files older than ${days} days...`);
            });
            cleanup.on('file-found', () => {
                found += 1;
                process.stdout.write(`\rScanning old files... ${found}`);
            });
            cleanup.on('file-deleted', () => {
                deleted += 1;
                process.stdout.write(`\rDeleting... ${drawProgressBar(deleted, found)}`);
            });

            const result = await cleanup.cleanup();
            process.stdout.write('\n');
            printCleanupResults(result);
            break;
        }

        default:
            console.error(`❌ Unknown command: ${command}`);
            showUsage();
            process.exit(1);
    }
} catch (error) {
    console.error(`❌ Fatal error: ${error.message}`);
    process.exit(1);
}
