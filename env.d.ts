/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** mock — усе з мока; mixed — готове з бекенду, решта з мока; real — лише бекенд. */
  readonly VITE_API?: 'mock' | 'mixed' | 'real'
}
