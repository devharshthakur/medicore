import { defineHandler } from 'nitro';
import { auth } from '@medcore/auth/server';

export default defineHandler((event) => auth.handler(event.req));
