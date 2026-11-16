import { PipeTransform, ArgumentMetadata, Injectable, BadRequestException } from '@nestjs/common';
import { validateAndNormalizeTicker } from '@atlas/market-data';

@Injectable()
export class TickerParamPipe implements PipeTransform<string, string> {
  transform(value: string, _metadata: ArgumentMetadata): string {
    const normalized = validateAndNormalizeTicker(value);
    if (!normalized) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: 'VALIDATION.INVALID_INPUT',
        message: `Ticker inválido: '${value}'`,
      });
    }
    return normalized;
  }
}
