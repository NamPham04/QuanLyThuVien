
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HealthController } from './health/health.controller';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { BooksModule } from './books/books.module';
import { CategoriesModule } from './categories/categories.module';
import { AuthorsModule } from './authors/authors.module';
import { MembersModule } from './members/members.module';
import { LoansModule } from './loans/loans.module';
import { RequestsModule } from './requests/requests.module';
import { ReservationsModule } from './reservations/reservations.module';
import { ReportsModule } from './reports/reports.module';
import { PublishersModule } from './publishers/publishers.module';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),

    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
            useFactory: (configService: ConfigService) => {
        return {
          type: 'mssql' as const,
          host: configService.get<string>('DB_HOST'),
          port: Number(configService.get<string>('DB_PORT')),
          username: configService.get<string>('DB_USERNAME'),
          password: configService.get<string>('DB_PASSWORD'),
          database: configService.get<string>('DB_DATABASE'),

          autoLoadEntities: true,
          synchronize: false,

          options: {
            encrypt: false,
            trustServerCertificate: true,
          },
        };
      },
    }),

    // Giới hạn mặc định rộng (300 lượt/phút/IP); riêng /auth/login siết chặt hơn trong controller
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),

    AuthModule,

    UsersModule,

    BooksModule,

    CategoriesModule,

    AuthorsModule,

    PublishersModule,

    MembersModule,

    LoansModule,

    RequestsModule,

    ReservationsModule,

    ReportsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
