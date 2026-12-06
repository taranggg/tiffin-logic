import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

const normaliseEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class SignUpDto {
  @Transform(normaliseEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Use at least 8 characters for your password.' })
  // bcrypt (Supabase Auth) only reads the first 72 bytes.
  @MaxLength(72, { message: 'Use at most 72 characters for your password.' })
  password!: string;
}

export class SignInDto {
  @Transform(normaliseEmail)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class RefreshDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  refresh_token!: string;
}
