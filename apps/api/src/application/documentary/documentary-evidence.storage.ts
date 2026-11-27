import { Injectable, InternalServerErrorException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * APP-23D-R3B-R3A-R3 — content-addressed documentary storage.
 *
 * Files live outside the database, under the Atlas data directory:
 *   <root>/<hash[0..2]>/<hash>.<ext>
 *
 * Content addressing gives free dedupe across contexts, and the hash is the
 * integrity check both on write and on read. The database stores only the
 * relative reference, never an absolute path.
 */

export interface StoredDocument {
  storageReference: string;
  contentHash: string;
  fileSize: number;
}

@Injectable()
export class DocumentaryEvidenceStorage {
  private readonly root: string;

  constructor(root?: string) {
    this.root =
      root ??
      process.env.ATLAS_DOCUMENTARY_EVIDENCE_DIR ??
      path.join(
        process.env.LOCALAPPDATA ?? process.env.USERPROFILE ?? process.cwd(),
        'Atlas',
        'documentary-evidence',
      );
  }

  resolveRoot(): string {
    return this.root;
  }

  /** Absolute, traversal-safe path for a stored reference. */
  resolve(reference: string): string {
    const normalised = reference.replace(/\\/g, '/');
    if (normalised.includes('..') || path.isAbsolute(normalised)) {
      throw new InternalServerErrorException({
        message: 'Invalid documentary storage reference',
        code: 'DOCUMENTARY_EVIDENCE.INVALID_STORAGE_REFERENCE',
      });
    }
    const absolute = path.resolve(this.root, normalised);
    const rootWithSep = `${path.resolve(this.root)}${path.sep}`;
    if (!`${absolute}${path.sep}`.startsWith(rootWithSep)) {
      throw new InternalServerErrorException({
        message: 'Documentary storage path escaped its root',
        code: 'DOCUMENTARY_EVIDENCE.INVALID_STORAGE_REFERENCE',
      });
    }
    return absolute;
  }

  save(buffer: Buffer, extension: string): StoredDocument {
    const contentHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const safeExtension = /^[a-z0-9]{1,8}$/.test(extension) ? extension : 'bin';
    const reference = `${contentHash.slice(0, 2)}/${contentHash}.${safeExtension}`;
    const absolute = this.resolve(reference);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });

    if (fs.existsSync(absolute)) {
      const existing = fs.readFileSync(absolute);
      const existingHash = crypto.createHash('sha256').update(existing).digest('hex');
      if (existingHash !== contentHash) {
        throw new InternalServerErrorException({
          message: 'Content-address collision detected',
          code: 'DOCUMENTARY_EVIDENCE.STORAGE_COLLISION',
        });
      }
      return { storageReference: reference, contentHash, fileSize: buffer.length };
    }

    const temporary = `${absolute}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(temporary, buffer);
    fs.renameSync(temporary, absolute);
    return { storageReference: reference, contentHash, fileSize: buffer.length };
  }

  read(reference: string): { buffer: Buffer; integrityOk: boolean } {
    const absolute = this.resolve(reference);
    if (!fs.existsSync(absolute)) {
      return { buffer: Buffer.alloc(0), integrityOk: false };
    }
    const buffer = fs.readFileSync(absolute);
    const expected = path.basename(absolute).split('.')[0];
    const actual = crypto.createHash('sha256').update(buffer).digest('hex');
    return { buffer, integrityOk: expected === actual };
  }
}
