/**
 * @module core
 * Barrel export for core platform services, database, metrics, audio, and diagnostics.
 */

export * from './db';
export * from './metrics';
export * from './syncAudit';
export * from './errorLogger';
export * from './platform';
export * from './paths';
export * from './sfx';
export * from './ambientAudio';
export * from './notifications';
export * from './lockScreenWidget';
export * from './spriteLoader';
export * from './ai';
export * from './insights';
export * from './quotes';
export { ErrorBoundary } from './ErrorBoundary';
