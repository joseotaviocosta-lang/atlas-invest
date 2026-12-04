import { Prisma, PrismaClient } from '@prisma/client';

/**
 * APP-24B-R4 — per-user saved Radar screener views.
 *
 * A saved view is a named shortcut to a screener filter/sort state. It stores
 * criteria only: never ranked results, tickers, frozen scores, quotes or any
 * portfolio/financial fact.
 */

export const RADAR_SAVED_VIEW_SCHEMA_VERSION = 1;
export const RADAR_SAVED_VIEW_MAX_PER_USER = 20;
export const RADAR_SAVED_VIEW_NAME_MAX_LENGTH = 60;

export type RadarSavedViewState = Record<string, unknown>;

export interface RadarSavedViewRow {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  state: RadarSavedViewState;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRadarSavedViewInput {
  userId: string;
  name: string;
  normalizedName: string;
  state: RadarSavedViewState;
  schemaVersion: number;
}

export interface UpdateRadarSavedViewInput {
  name?: string;
  normalizedName?: string;
  state?: RadarSavedViewState;
}

/** Raised when the per-user unique (user_id, normalized_name) index is hit. */
export class RadarSavedViewNameConflictError extends Error {
  constructor() {
    super('A saved view with this name already exists.');
    this.name = 'RadarSavedViewNameConflictError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface IRadarSavedViewRepository {
  list(userId: string): Promise<RadarSavedViewRow[]>;
  count(userId: string): Promise<number>;
  findById(userId: string, id: string): Promise<RadarSavedViewRow | null>;
  create(input: CreateRadarSavedViewInput): Promise<RadarSavedViewRow>;
  update(
    userId: string,
    id: string,
    input: UpdateRadarSavedViewInput,
  ): Promise<RadarSavedViewRow | null>;
  delete(userId: string, id: string): Promise<boolean>;
}

function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002'
  );
}

function isJsonObject(value: unknown): value is RadarSavedViewState {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class RadarSavedViewRepository implements IRadarSavedViewRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapRow(row: {
    id: string;
    userId: string;
    name: string;
    normalizedName: string;
    state: unknown;
    schemaVersion: number;
    createdAt: Date;
    updatedAt: Date;
  }): RadarSavedViewRow {
    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      normalizedName: row.normalizedName,
      // Invalid JSON shapes stay invalid on purpose; the application layer must
      // fail closed instead of silently repairing a saved screener.
      state: isJsonObject(row.state) ? row.state : { __invalidState: row.state ?? null },
      schemaVersion: row.schemaVersion,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async list(userId: string): Promise<RadarSavedViewRow[]> {
    const rows = await this.prisma.radarSavedViewRecord.findMany({
      where: { userId },
      orderBy: [{ updatedAt: 'desc' }, { name: 'asc' }],
    });
    return rows.map((row) => this.mapRow(row));
  }

  async count(userId: string): Promise<number> {
    return this.prisma.radarSavedViewRecord.count({ where: { userId } });
  }

  async findById(userId: string, id: string): Promise<RadarSavedViewRow | null> {
    const row = await this.prisma.radarSavedViewRecord.findFirst({ where: { id, userId } });
    return row ? this.mapRow(row) : null;
  }

  async create(input: CreateRadarSavedViewInput): Promise<RadarSavedViewRow> {
    try {
      const row = await this.prisma.radarSavedViewRecord.create({
        data: {
          userId: input.userId,
          name: input.name,
          normalizedName: input.normalizedName,
          state: input.state as Prisma.InputJsonValue,
          schemaVersion: input.schemaVersion,
        },
      });
      return this.mapRow(row);
    } catch (error) {
      if (isPrismaUniqueViolation(error)) throw new RadarSavedViewNameConflictError();
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    input: UpdateRadarSavedViewInput,
  ): Promise<RadarSavedViewRow | null> {
    try {
      const result = await this.prisma.radarSavedViewRecord.updateMany({
        where: { id, userId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.normalizedName !== undefined ? { normalizedName: input.normalizedName } : {}),
          ...(input.state !== undefined ? { state: input.state as Prisma.InputJsonValue } : {}),
        },
      });
      if (result.count === 0) return null;
      return this.findById(userId, id);
    } catch (error) {
      if (isPrismaUniqueViolation(error)) throw new RadarSavedViewNameConflictError();
      throw error;
    }
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const result = await this.prisma.radarSavedViewRecord.deleteMany({ where: { id, userId } });
    return result.count > 0;
  }
}
