/* Настройки web-ext (линт и сборка): в архив и проверку попадают
   только файлы расширения — без dev-инструментов и материалов
   магазина. Обнаруживается автоматически (config discovery). */
module.exports = {
  ignoreFiles: [
    "tools",
    "tools/**",
    "store",
    "store/**",
    "*.md",
    ".git/**",
    "node_modules/**",
    "web-ext-artifacts/**",
    "web-ext-config.cjs",
    "package.json",
    "package-lock.json",
  ],
};
