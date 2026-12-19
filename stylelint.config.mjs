export default {
  extends: ['systomic/configs/stylelint.mjs'],
  rules: {
    'systomic/animation-duration': [true, { limits: { toast: 500 }, severity: 'warning' }],
  },
};
