import {
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { RADAR_SAVED_VIEW_REPOSITORY } from '../../database/tokens';
import {
  RADAR_SAVED_VIEW_MAX_PER_USER,
  RADAR_SAVED_VIEW_SCHEMA_VERSION,
  RadarSavedViewNameConflictError,
  type IRadarSavedViewRepository,
  type RadarSavedViewRow,
} from '@atlas/database';
import {
  SAVED_VIEW_STATE_SCHEMA_VERSION,
  canonicalizeSavedViewState,
  normalizeSavedViewName,
  savedViewNameSchema,
  savedViewStateKey,
  savedViewStateSchema,
  type SavedViewState,
} from './radar-saved-view-state';

/**
 * APP-24B-R4 — saved Radar screener views.
 *
 * This service persists and returns named filter shortcuts. It never touches
 * the Radar engine, market providers, snapshots, signals, portfolio state or
 * the financial ledger. Applying a view is a client-side URL/read-model
 * projection that happens elsewhere with zero provider calls.
 */

export interface RadarSavedViewDto {
  id: string;
  name: string;
  schemaVersion: number;
  state: SavedViewState;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRadarSavedViewCommand {
  name: string;
  state: SavedViewState;
}

export interface UpdateRadarSavedViewCommand {
  name?: string;
  state?: SavedViewState;
}

@Injectable()
export class RadarSavedViewService {
  constructor(
    @Inject(RADAR_SAVED_VIEW_REPOSITORY)
    private readonly repository: IRadarSavedViewRepository,
  ) {}

  async list(userId: string): Promise<RadarSavedViewDto[]> {
    const rows = await this.repository.list(userId);
    return rows.map((row) => this.toDto(row));
  }

  async create(userId: string, command: CreateRadarSavedViewCommand): Promise<RadarSavedViewDto> {
    const name = savedViewNameSchema.parse(command.name);
    const normalizedName = normalizeSavedViewName(name);
    const state = canonicalizeSavedViewState(command.state);

    const currentCount = await this.repository.count(userId);
    if (currentCount >= RADAR_SAVED_VIEW_MAX_PER_USER) {
      throw new ConflictException({
        code: 'RADAR.SAVED_VIEW_LIMIT_REACHED',
        message: `Limite de ${RADAR_SAVED_VIEW_MAX_PER_USER} views salvas por usuário atingido.`,
      });
    }

    try {
      const row = await this.repository.create({
        userId,
        name,
        normalizedName,
        state,
        schemaVersion: SAVED_VIEW_STATE_SCHEMA_VERSION,
      });
      return this.toDto(row);
    } catch (error) {
      if (error instanceof RadarSavedViewNameConflictError) {
        throw new ConflictException({
          code: 'RADAR.SAVED_VIEW_NAME_CONFLICT',
          message: 'Já existe uma view salva com este nome.',
        });
      }
      throw error;
    }
  }

  async update(
    userId: string,
    id: string,
    command: UpdateRadarSavedViewCommand,
  ): Promise<RadarSavedViewDto> {
    const existing = await this.repository.findById(userId, id);
    if (!existing) throw this.notFound();

    const currentState = this.parseRowState(existing);
    const nextName =
      command.name !== undefined ? savedViewNameSchema.parse(command.name) : undefined;
    const nextState =
      command.state !== undefined ? canonicalizeSavedViewState(command.state) : undefined;

    const nameChanged = nextName !== undefined && nextName !== existing.name;
    const stateChanged =
      nextState !== undefined && savedViewStateKey(nextState) !== savedViewStateKey(currentState);
    if (!nameChanged && !stateChanged) {
      return this.toDto(existing);
    }

    try {
      const row = await this.repository.update(userId, id, {
        ...(nextName !== undefined
          ? { name: nextName, normalizedName: normalizeSavedViewName(nextName) }
          : {}),
        ...(nextState !== undefined ? { state: nextState } : {}),
      });
      if (!row) throw this.notFound();
      return this.toDto(row);
    } catch (error) {
      if (error instanceof RadarSavedViewNameConflictError) {
        throw new ConflictException({
          code: 'RADAR.SAVED_VIEW_NAME_CONFLICT',
          message: 'Já existe uma view salva com este nome.',
        });
      }
      throw error;
    }
  }

  async delete(userId: string, id: string): Promise<{ deleted: true }> {
    const deleted = await this.repository.delete(userId, id);
    if (!deleted) throw this.notFound();
    return { deleted: true };
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'RADAR.SAVED_VIEW_NOT_FOUND',
      message: 'View salva não encontrada.',
    });
  }

  private parseRowState(row: RadarSavedViewRow): SavedViewState {
    if (row.schemaVersion !== RADAR_SAVED_VIEW_SCHEMA_VERSION) {
      throw new InternalServerErrorException({
        code: 'RADAR.SAVED_VIEW_SCHEMA_UNSUPPORTED',
        message: 'A view salva usa uma versão de schema não suportada.',
      });
    }
    const parsed = savedViewStateSchema.safeParse(row.state);
    if (!parsed.success) {
      throw new InternalServerErrorException({
        code: 'RADAR.SAVED_VIEW_STATE_INVALID',
        message: 'Os critérios da view salva são inválidos.',
      });
    }
    return parsed.data;
  }

  private toDto(row: RadarSavedViewRow): RadarSavedViewDto {
    return {
      id: row.id,
      name: row.name,
      schemaVersion: row.schemaVersion,
      state: this.parseRowState(row),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
