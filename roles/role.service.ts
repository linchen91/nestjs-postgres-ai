import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Role } from './role.entity';
import { Device } from '../devices/device.entity';
import { field } from '../common/input.util';

type RoleInput = {
  Name: string;
  DeviceIds: number[];
};

function parseDeviceIds(body: any): number[] | undefined {
  const value = field<any>(
    body,
    'DeviceIds',
    'deviceids',
    'device_ids',
    'Devices',
  );
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (item && typeof item === 'object') return Number(item.Id ?? item.id);
      return Number(item);
    })
    .filter((id) => Number.isFinite(id));
}

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly repo: Repository<Role>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
  ) {}

  private normalize(body: any): Partial<RoleInput> {
    const data: Partial<RoleInput> = {};
    const name = field<string>(body, 'Name', 'name');
    if (name !== undefined) {
      if (name === null || !String(name).trim()) {
        throw new BadRequestException('Name is required');
      }
      data.Name = String(name).trim();
    }
    const deviceIds = parseDeviceIds(body);
    if (deviceIds !== undefined) data.DeviceIds = deviceIds;
    return data;
  }

  async create(body: any) {
    const { Name, DeviceIds = [] } = this.normalize(body) as RoleInput;
    if (!Name) throw new BadRequestException('Name is required');

    const role = new Role();
    role.Name = Name;
    role.Devices = DeviceIds.length
      ? await this.deviceRepo.find({
          where: { Id: In(DeviceIds) },
          order: { Id: 'ASC' },
        })
      : [];

    return this.repo.save(role);
  }

  findAll() {
    return this.repo.find({
      relations: { Devices: true },
      order: { Id: 'ASC' },
    });
  }

  async findOne(id: number) {
    const r = await this.repo.findOne({
      where: { Id: id },
      relations: { Devices: true },
    });
    if (!r) {
      throw new NotFoundException(`Role with id ${id} not found`);
    }
    return r;
  }

  async update(id: number, body: any) {
    const r = await this.repo.findOne({
      where: { Id: id },
      relations: { Devices: true },
    });
    if (!r) {
      throw new NotFoundException(`Role with id ${id} not found`);
    }

    const data = this.normalize(body);
    if (data.Name !== undefined) r.Name = data.Name;
    if (data.DeviceIds !== undefined) {
      r.Devices = data.DeviceIds.length
        ? await this.deviceRepo.find({
            where: { Id: In(data.DeviceIds) },
            order: { Id: 'ASC' },
          })
        : [];
    }
    return this.repo.save(r);
  }

  async remove(id: number) {
    const r = await this.repo.findOne({
      where: { Id: id },
      relations: { Devices: true },
    });
    if (!r) {
      throw new NotFoundException(`Role with id ${id} not found`);
    }
    if (r.Devices?.length) {
      await this.repo
        .createQueryBuilder()
        .relation(Role, 'Devices')
        .of(id)
        .remove(r.Devices);
    }
    await this.repo.delete({ Id: id });
    return { message: 'Role deleted' };
  }
}
