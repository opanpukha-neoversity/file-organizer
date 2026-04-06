import crypto from 'crypto';
import fs from 'fs';


export const LARGE_FILE_THRESHOLD = 10 * 1024 * 1024;

export function formatSize(bytes) {
    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} KB`;
    } else if (bytes < 1024 * 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    } else {
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }
}

export function drawProgressBar(current, total, width = 20) {
    const percentage = current / total;
    const filled = Math.round(percentage * width);
    const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
    return `${bar} ${current}/${total}`;
}

export function formatDaysAgo(date) {
    const diffMs = Date.now() - date.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function truncateMiddle(value, maxLength = 60) {
    if (value.length <= maxLength) return value;
    const part = Math.floor((maxLength - 3) / 2);
    return `${value.slice(0, part)}...${value.slice(-part)}`;
}

export function calculateHash(filePath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);

        stream.on('data', (chunk) => hash.update(chunk));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', reject);
    });
}
