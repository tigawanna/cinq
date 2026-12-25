module.exports = function (api) {
  api.cache(true);
  return {
    // Jazz uses `import.meta`.
    presets: [["babel-preset-expo", { unstable_transformImportMeta: true }]],
  };
};
