import typescript from '@rollup/plugin-typescript';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';

export default (command) => {
  const isWatchMode = !!command.watch;

  return {
    input: 'src/index.tsx',
    output: {
      file: 'dist/index.mjs',
      format: 'esm',
			sourcemap: isWatchMode,
    },
    plugins: [
      nodeResolve({
        extensions: ['.js', '.jsx', '.ts', '.tsx']
      }),
      typescript({
				sourceMap: isWatchMode,
			}),
      // 若不是 watch 模式，才压缩代码
      !isWatchMode && terser()
    ].filter(Boolean)
  };
};
