import fs from 'fs/promises';
import path from 'path';
import { ScannerBase } from "./base.js";


export class Scanner extends ScannerBase {
    constructor(directory) {
        super();
        this.directory = directory;
        this.data = this.data = this.createEmptyData();
    }

    createEmptyData() {
        return {
            files: [],
            totalFiles: 0,
            totalSize: 0,
            filesByExtensions: {},
            filesByDate: {
                last7Days: 0,
                last30Days: 0,
                olderThan90Days: 0,
            },
            largestFiles: [],
            oldest: null,
        };
    }

    async scan(scanPath = this.directory) {
        this.data = this.createEmptyData();
        try {
            this.emit('scan-start', { directory: scanPath });

            await this.dfsWalk(scanPath);
            this.data.largestFiles = [...this.data.files].sort((a, b) => b.size - a.size).slice(0, 3);
            this.emit('scan-complete', this.data);
            return this.data;
        } catch (error) {
            await this.handleError(error, scanPath);
            throw error;
        }
    }

    async processFile(filePath) {
        try {
            const stats = await fs.stat(filePath);
            const extension = path.extname(filePath).toLowerCase() || '(other)';

            const fileData = {
                path: filePath,
                size: stats.size,
                mtime: stats.mtime,
                extension
            };

            this.emit('file-found', fileData);

            this.data.files.push(fileData);
            this.data.totalFiles += 1;
            this.data.totalSize += stats.size;

            if (!this.data.filesByExtensions[extension]) {
                this.data.filesByExtensions[extension] = {
                    count: 0,
                    totalSize: 0,
                };
            }

            this.data.filesByExtensions[extension].count += 1;
            this.data.filesByExtensions[extension].totalSize += stats.size;

            const now = Date.now();
            const diffDays = (now - stats.mtime.getTime()) / (1000 * 60 * 60 * 24);

            if (diffDays <= 7) {
                this.data.filesByDate.last7Days += 1;
            }

            if (diffDays <= 30) {
                this.data.filesByDate.last30Days += 1;
            }

            if (diffDays > 90) {
                this.data.filesByDate.olderThan90Days += 1;
            }

            if (!this.data.oldest || stats.mtime < this.data.oldest.mtime) {
                this.data.oldest = {
                    path: filePath,
                    mtime: stats.mtime,
                    size: stats.size,
                };
            }

        } catch (error) {
            await this.handleError(error, filePath);
        }
    }
}
