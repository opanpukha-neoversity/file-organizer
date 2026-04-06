import fs from 'fs/promises';
import {ScannerBase} from './base.js';
import {formatDaysAgo} from './utils.js';


export class Cleanup extends ScannerBase {
    constructor(directory, olderThanDays = 90, confirm = false) {
        super();
        this.directory = directory;
        this.olderThanDays = olderThanDays;
        this.confirm = confirm;
        this.candidates = [];
    }

    async cleanup(directory = this.directory, olderThanDays = this.olderThanDays, confirm = this.confirm) {
        this.directory = directory;
        this.olderThanDays = olderThanDays;
        this.confirm = confirm;
        this.candidates = [];

        try {
            this.emit('cleanup-start', {directory, olderThanDays, confirm});
            await this.dfsWalk(directory);

            const totalSize = this.candidates.reduce((sum, file) => sum + file.size, 0);
            const result = {
                olderThanDays,
                confirm,
                files: this.candidates,
                totalFiles: this.candidates.length,
                totalSize,
                deletedFiles: 0,
                freedSpace: 0,
            };

            if (!confirm) {
                this.emit('cleanup-complete', result);
                return result;
            }

            for (const file of this.candidates) {
                try {
                    await fs.unlink(file.path);
                    result.deletedFiles += 1;
                    result.freedSpace += file.size;
                    this.emit('file-deleted', file);
                } catch (error) {
                    await this.handleError(error, file.path);
                }
            }

            this.emit('cleanup-complete', result);
            return result;
        } catch (error) {
            await this.handleError(error, directory);
            throw error;
        }
    }

    async processFile(filePath) {
        try {
            const stats = await fs.stat(filePath);
            const daysOld = formatDaysAgo(stats.mtime);

            if (daysOld > this.olderThanDays) {
                const fileData = {
                    path: filePath,
                    size: stats.size,
                    mtime: stats.mtime,
                    daysOld,
                };
                this.candidates.push(fileData);
                this.emit('file-found', fileData);
            }
        } catch (error) {
            await this.handleError(error, filePath);
        }
    }
}
