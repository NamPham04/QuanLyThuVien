
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Internal server error';

    const errorMessage =
      exception instanceof Error
        ? exception.message
        : String(exception);

    // Log lỗi nội bộ
    this.logger.error(
      `${request.method} ${request.url} - ${errorMessage}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    // Chuẩn hóa phản hồi
    response.status(status).json({
      statusCode: status,
      success: false,
      timestamp: new Date().toISOString(),
      path: request.url,
      message:
        status === HttpStatus.INTERNAL_SERVER_ERROR
          ? 'Internal server error'
          : typeof message === 'string'
            ? message
            : Array.isArray((message as any).message)
              ? (message as any).message.join('; ')
              : ((message as any).message ?? 'Đã có lỗi xảy ra'),
    });
  }
}
