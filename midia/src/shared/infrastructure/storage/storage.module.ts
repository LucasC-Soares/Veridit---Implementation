import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalObjectStorage } from './local-object-storage';
import { ObjectStorage, OBJECT_STORAGE } from './object-storage.port';
import { S3ObjectStorage } from './s3-object-storage';

@Global()
@Module({
  providers: [
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService): ObjectStorage => {
        const isS3Configured = Boolean(config.get<string>('S3_ENDPOINT'));
        if (isS3Configured) {
          return new S3ObjectStorage(config);
        }
        return new LocalObjectStorage();
      },
    },
  ],
  exports: [OBJECT_STORAGE],
})
export class StorageModule {}
