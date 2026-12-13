import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { User } from '../users/user.entity';
import { AuthLoginDto, AuthTokenDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  hashPassword(plain: string): Promise<string> {
    return bcrypt.hash(plain, 10);
  }

  async verifyPassword(plain: string, hashed: string): Promise<boolean> {
    try {
      return await bcrypt.compare(plain, hashed);
    } catch {
      return false;
    }
  }

  private findByAccountWithPwd(account: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('u')
      .addSelect('u.Pwd')
      .where('u.Account = :account', { account })
      .getOne();
  }

  async login(authLoginDto: AuthLoginDto): Promise<AuthTokenDto> {
    const account = String(authLoginDto?.account ?? '').trim();
    const password = String(authLoginDto?.password ?? '');
    if (!account || !password) {
      throw new HttpException(
        'Account or Password error',
        HttpStatus.BAD_REQUEST,
      );
    }

    const user = await this.findByAccountWithPwd(account);

    if (!user || !(await this.verifyPassword(password, user.Pwd))) {
      throw new HttpException(
        'Account or Password error',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.IsActive === false) {
      throw new HttpException('Account is inactive', HttpStatus.BAD_REQUEST);
    }

    const access_token = this.jwtService.sign({ sub: user.Account });
    return { access_token, token_type: 'bearer' };
  }

  async getCurrentUser(account: string): Promise<User | null> {
    const user = await this.userRepository.findOne({
      where: { Account: account },
    });

    if (!user) {
      throw new HttpException('User not found', HttpStatus.UNAUTHORIZED);
    }
    return user;
  }
}
