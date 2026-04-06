import {EventEmitter} from "events";
import fs from "fs/promises";
import path from "path";


export class ScannerBase extends EventEmitter {
    constructor() {
        super();
    }

    async scan(scanPath) {}

    async dfsWalk(currentPath) {
        const dir = await fs.opendir(currentPath);

        for await (const entry of dir) {
            const fullPath = path.join(currentPath, entry.name);

            if (entry.isDirectory()) {
                await this.dfsWalk(fullPath);
            } else if (entry.isFile()) {
                await this.processFile(fullPath)
            }
        }
    }

    async processFile(filePath) {}

    async handleError(error, filePath) {
        if (error.code === 'ENOENT') {
            console.error(`Directory not found: ${filePath}`);
        } else if (error.code === 'EACCES') {
            console.error(`Permission denied: ${filePath}`);
        } else {
            console.error(`Unexpected error while processing file ${filePath}: ${error.message}`);
        }
    }
}
