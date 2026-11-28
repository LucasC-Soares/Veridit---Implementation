import { IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

const ALLOWED_SITE_PROTOCOLS = ['http', 'https'];

export class CreateCaptureDto {
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @IsUrl({ require_protocol: true, protocols: ALLOWED_SITE_PROTOCOLS })
  @MaxLength(2048)
  siteUrl!: string;
}
