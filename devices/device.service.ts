import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Device } from './device.entity';
import { User } from '../users/user.entity';
import { asBoolean, asNumber, field } from '../common/input.util';

@Injectable()
export class DeviceService {
  constructor(
    @InjectRepository(Device)
    private readonly repo: Repository<Device>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  private normalize(body: any): Partial<Device> {
    const data: Partial<Device> = {};
    const code = field<string>(body, 'Code', 'code');
    const name = field<string>(body, 'Name', 'name');
    const deviceType = field<string>(
      body,
      'DeviceType',
      'devicetype',
      'device_type',
    );
    const params = field<string>(body, 'Params', 'params');
    const lat = field<any>(body, 'Lat', 'lat');
    const lng = field<any>(body, 'Lng', 'lng');
    const active = asBoolean(field(body, 'IsActive', 'isactive', 'is_active'));
    const status = field<string>(body, 'Status', 'status');

    if (code !== undefined)
      data.Code = code === null ? undefined : String(code).trim();
    if (name !== undefined)
      data.Name = name === null ? undefined : String(name);
    if (deviceType !== undefined)
      data.DeviceType = deviceType === null ? undefined : String(deviceType);
    if (params !== undefined)
      data.Params =
        params === null
          ? undefined
          : typeof params === 'string'
            ? params
            : JSON.stringify(params);
    if (lat !== undefined) data.Lat = asNumber(lat);
    if (lng !== undefined) data.Lng = asNumber(lng);
    if (active !== undefined) data.IsActive = active;
    if (status !== undefined)
      data.Status = status === null ? undefined : String(status);
    return data;
  }

  async create(body: any) {
    const data = this.normalize(body);
    if (!data.Code) throw new BadRequestException('Code is required');
    if (data.IsActive === undefined) data.IsActive = true;

    try {
      const d = this.repo.create(data);
      return await this.repo.save(d);
    } catch (error) {
      if (error?.code === '23505') {
        throw new ConflictException(
          `Device with code "${data.Code}" already exists`,
        );
      }
      throw error;
    }
  }

  async findAll(userAccount?: string) {
    if (userAccount) {
      const user = await this.userRepo.findOne({
        where: { Account: userAccount },
      });
      if (!user || user.RoleId === null || user.RoleId === undefined) return [];

      const rows: Array<{ deviceid: string | number }> =
        await this.dataSource.query(
          'SELECT deviceid FROM roledevices WHERE roleid = $1',
          [user.RoleId],
        );
      const ids = rows.map((row) => Number(row.deviceid));
      if (ids.length === 0) return [];

      return this.repo.find({ where: { Id: In(ids) }, order: { Id: 'ASC' } });
    }

    return this.repo.find({ order: { Id: 'ASC' } });
  }

  async findOne(id: number) {
    const d = await this.repo.findOne({ where: { Id: id } });
    if (!d) {
      throw new NotFoundException(`Device with id ${id} not found`);
    }
    return d;
  }

  async update(id: number, body: any) {
    const d = await this.repo.findOne({ where: { Id: id } });
    if (!d) {
      throw new NotFoundException(`Device with id ${id} not found`);
    }

    const data = this.normalize(body);
    try {
      await this.repo.update({ Id: id }, data);
      return this.repo.findOne({ where: { Id: id } });
    } catch (error) {
      if (error?.code === '23505') {
        throw new ConflictException(
          `Device with code "${data.Code ?? d.Code}" already exists`,
        );
      }
      throw error;
    }
  }

  async remove(id: number) {
    const d = await this.repo.findOne({ where: { Id: id } });
    if (!d) {
      throw new NotFoundException('Device not found');
    }
    try {
      await this.repo.delete({ Id: id });
    } catch (error) {
      if (error?.code === '23503') {
        throw new ConflictException(
          'Device is referenced by a role and cannot be deleted',
        );
      }
      throw error;
    }
    return { message: 'Device deleted' };
  }
}
