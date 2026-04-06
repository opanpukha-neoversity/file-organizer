import fs from "fs/promises";
import { calculateHash } from "./utils.js";
import { ScannerBase } from "./base.js";


export class DuplicateFinder extends ScannerBase {
    constructor(directory) {
        super();
        this.directory = directory;
        this.files = [];
        this.hashGroups = new Map();
    }

    async scan(scanPath = this.directory) {
        try {
            this.files = [];
            this.hashGroups = new Map();

            this.emit('scan-start', { directory: scanPath });

            await this.dfsWalk(scanPath);

            const duplicateGroups = [...this.hashGroups.entries()]
                .filter(([, files]) => files.length > 1)
                .map(([hash, files]) => {
                    const fileSize = files[0].size;
                    const wastedSpace = fileSize * (files.length - 1);

                    return {
                        hash,
                        files,
                        fileSize,
                        copies: files.length,
                        wastedSpace,
                    };
                });
            const totalWastedSpace = duplicateGroups.reduce(
                (sum, group) => sum + group.wastedSpace,
                0
            );

            const result = {
                totalFiles: this.files.length,
                duplicateGroups,
                totalWastedSpace,
            };
            this.emit('duplicates-found', result);
            this.emit('scan-complete', result);
            return result;
        } catch (error) {
            await this.handleError(error, scanPath);
            throw error;
        }
    }

    async processFile(filePath) {
        try {
            const hash = await calculateHash(filePath);
            const stats = await fs.stat(filePath);
            const fileData = {
                path: filePath,
                size: stats.size,
                mtime: stats.mtime,
                hash
            };

            this.files.push(fileData);

            const group = this.hashGroups.get(hash) || [];
            group.push(fileData);
            this.hashGroups.set(hash, group);

            this.emit('file-processed', fileData);
        } catch (error) {
            await this.handleError(error, filePath);
        }
    }


}
