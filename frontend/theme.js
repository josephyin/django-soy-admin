// Soybean Admin's default theme settings, with info following primary.
const colors = {
  primary: ['#646cff', '#646cff', '#3634b3'],
  success: ['#52c41a', '#52c41a', '#237804'],
  warning: ['#faad14', '#faad14', '#ad6800'],
  error: ['#f5222d', '#f5222d', '#a8071a'],
};
colors.info = colors.primary;
const common = { borderRadius: '6px' };
for (const [key, [base, hover, pressed]] of Object.entries(colors)) {
  common[key + 'Color'] = common[key + 'ColorSuppl'] = base;
  common[key + 'ColorActive'] = base + '1a';
  common[key + 'ColorHover'] = hover;
  common[key + 'ColorPressed'] = pressed;
}
export const themeOverrides = { common, Tag: { borderRadius: '6px' } };
