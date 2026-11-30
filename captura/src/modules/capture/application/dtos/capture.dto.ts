import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { CaptureInput } from '../../domain/media-sessions.port';

const ALLOWED_SITE_PROTOCOLS = ['http', 'https'];

const FIRST_PAGE = 1;
const MIN_PAGE_SIZE = 1;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const CAPTURE_INPUT_KINDS: CaptureInput['kind'][] = [
  'click',
  'scroll',
  'type',
  'key',
  'back',
];
const ALLOWED_INPUT_KEYS = [
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
];
const MAX_TYPED_TEXT_LENGTH = 500;

const isInputKind = (kind: CaptureInput['kind']) => (input: CaptureInputDto) =>
  input.kind === kind;

export class CreateCaptureDto {
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @IsUrl({ require_protocol: true, protocols: ALLOWED_SITE_PROTOCOLS })
  @MaxLength(2048)
  siteUrl!: string;
}

export class ListCapturesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(FIRST_PAGE)
  page: number = FIRST_PAGE;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_PAGE_SIZE)
  @Max(MAX_PAGE_SIZE)
  limit: number = DEFAULT_PAGE_SIZE;
}

export class CaptureInputDto {
  @IsIn(CAPTURE_INPUT_KINDS)
  kind!: CaptureInput['kind'];

  @ValidateIf(isInputKind('click'))
  @IsNumber()
  @Min(0)
  x?: number;

  @ValidateIf(isInputKind('click'))
  @IsNumber()
  @Min(0)
  y?: number;

  @ValidateIf(isInputKind('scroll'))
  @IsNumber()
  deltaX?: number;

  @ValidateIf(isInputKind('scroll'))
  @IsNumber()
  deltaY?: number;

  @ValidateIf(isInputKind('type'))
  @IsString()
  @MaxLength(MAX_TYPED_TEXT_LENGTH)
  text?: string;

  @ValidateIf(isInputKind('key'))
  @IsIn(ALLOWED_INPUT_KEYS)
  key?: string;
}
