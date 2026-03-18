declare module 'obj2gltf' {
  function obj2gltf(objPath: string, options?: { binary?: boolean }): Promise<Buffer>;
  export = obj2gltf;
}
