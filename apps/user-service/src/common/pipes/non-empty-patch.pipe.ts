import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class NonEmptyPatchPipe implements PipeTransform<unknown, object> {
  transform(value: unknown): object {
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.values(value).every((field: unknown) => field === undefined)
    ) {
      throw new BadRequestException('Provide at least one field to update');
    }

    return value;
  }
}
