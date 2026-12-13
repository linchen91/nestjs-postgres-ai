import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { User } from './user.entity';
import { UsersRepository } from './user.repository';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import * as bcrypt from 'bcrypt';

/** Accept both PascalCase (FastAPI contract) and legacy lowercase JSON. */
function field<T = any>(body: any, ...names: string[]): T | undefined {
  if (!body || typeof body !== 'object') return undefined;
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(body, name)) return body[name];
  }
  const lower = new Map(
    Object.keys(body).map((key) => [key.toLowerCase(), body[key]]),
  );
  for (const name of names) {
    const value = lower.get(name.toLowerCase());
    if (value !== undefined) return value as T;
  }
  return undefined;
}

function asBoolean(value: any): boolean | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const text = String(value).toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on', 'active'].includes(text)) return true;
  if (['0', 'false', 'no', 'n', 'off', 'inactive'].includes(text)) return false;
  return Boolean(value);
}

@Injectable()
export class UserService {
  constructor(private readonly repo: UsersRepository) {}

  private normalize(body: any, requirePassword: boolean): Partial<User> {
    const Account = field<string>(body, 'Account', 'account');
    const Pwd = field<string>(body, 'Pwd', 'pwd', 'password', 'Password');
    const Name = field<string>(body, 'Name', 'name');
    const Email = field<string>(body, 'Email', 'email');
    const IsActive = asBoolean(
      field(body, 'IsActive', 'isactive', 'is_active'),
    );
    const roleValue = field<any>(body, 'RoleId', 'roleid', 'role_id');

    if (requirePassword && (!Pwd || !String(Pwd).trim())) {
      throw new BadRequestException('pwd is required');
    }
    if (Account !== undefined && !String(Account).trim()) {
      throw new BadRequestException('account is required');
    }

    const data: Partial<User> = {};
    if (Account !== undefined) data.Account = String(Account).trim();
    if (Name !== undefined)
      data.Name = Name === null ? undefined : String(Name);
    if (Email !== undefined)
      data.Email = Email === null ? undefined : String(Email);
    if (IsActive !== undefined) data.IsActive = IsActive;
    if (roleValue !== undefined) {
      (data as any).RoleId =
        roleValue === null || roleValue === '' ? null : Number(roleValue);
    }
    return data;
  }

  async create(body: CreateUserDto) {
    const data = this.normalize(body, true);
    if (!data.Account) throw new BadRequestException('account is required');

    const exists = await this.repo.findByAccount(data.Account);
    if (exists) {
      throw new ConflictException(
        `User with account "${data.Account}" already exists`,
      );
    }

    const Pwd = field<string>(body, 'Pwd', 'pwd', 'password', 'Password')!;
    data.Pwd = await bcrypt.hash(String(Pwd), 10);
    if (data.IsActive === undefined) data.IsActive = true;

    try {
      const saved = await this.repo.create(data);
      delete (saved as any).Pwd;
      return saved;
    } catch (error) {
      if (error?.code === '23505') {
        throw new ConflictException(
          `User with account "${data.Account}" already exists`,
        );
      }
      throw error;
    }
  }

  async findAll(): Promise<User[]> {
    return this.repo.findAll();
  }

  async findOne(id: number): Promise<User> {
    const u = await this.repo.findById(id);
    if (!u) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return u;
  }

  async update(id: number, body: UpdateUserDto): Promise<User> {
    const exists = await this.repo.findById(id);
    if (!exists) {
      throw new NotFoundException(`User with id ${id} not found`);
    }

    const data = this.normalize(body, false);
    const Pwd = field<string>(body, 'Pwd', 'pwd', 'password', 'Password');
    if (Pwd) {
      data.Pwd = await bcrypt.hash(String(Pwd), 10);
    }

    return this.repo.update(id, data);
  }

  async remove(id: number): Promise<{ message: string }> {
    const exists = await this.repo.findById(id);
    if (!exists) throw new NotFoundException('User not found');

    await this.repo.remove(id);
    return { message: 'User deleted' };
  }
}
