import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';

/**
 * Mirrors the FastAPI lifespan: create missing tables (idempotent) and seed
 * the default admin account. This keeps login self-healing on a fresh DB.
 */
@Injectable()
export class DatabaseBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger('DatabaseBootstrap');

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap() {
    try {
      await this.createTables();
      await this.seedAdmin();
    } catch (error) {
      this.logger.error(
        `Database bootstrap failed: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  private async createTables() {
    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" SERIAL PRIMARY KEY,
        "account" varchar(50) NOT NULL UNIQUE,
        "name" varchar(50),
        "email" varchar(50),
        "pwd" varchar(200) NOT NULL,
        "isactive" boolean DEFAULT true,
        "roleid" bigint,
        "createddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updateddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS "devices" (
        "id" SERIAL PRIMARY KEY,
        "code" varchar(50) UNIQUE,
        "name" varchar(50),
        "devicetype" varchar(20),
        "params" varchar(200),
        "lat" numeric(9,6),
        "lng" numeric(9,6),
        "isactive" boolean DEFAULT true,
        "status" varchar(20),
        "createddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updateddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS "roles" (
        "id" SERIAL PRIMARY KEY,
        "name" varchar(50),
        "createddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updateddate" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await this.dataSource.query(`
      CREATE TABLE IF NOT EXISTS "roledevices" (
        "roleid" bigint NOT NULL REFERENCES "roles"("id"),
        "deviceid" bigint NOT NULL REFERENCES "devices"("id"),
        PRIMARY KEY ("roleid", "deviceid")
      )
    `);
  }

  private async seedAdmin() {
    const passwordHash = await bcrypt.hash('admin123', 10);
    const result = await this.dataSource.query(
      `
        INSERT INTO "users" ("account", "name", "email", "pwd", "isactive", "roleid", "createddate", "updateddate")
        SELECT $1::varchar, $2::varchar, $3::varchar, $4::varchar, true, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        WHERE NOT EXISTS (SELECT 1 FROM "users" WHERE "account" = $1::varchar)
        RETURNING "id"
      `,
      ['admin', 'Admin', 'admin@example.com', passwordHash],
    );
    if (Array.isArray(result) && result.length > 0) {
      this.logger.log('Seeded default admin user (admin / admin123)');
    }
  }
}
