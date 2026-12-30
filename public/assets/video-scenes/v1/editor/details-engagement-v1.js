export const FIELD_KEYS = [
  "bride",
  "groom",
  "date",
  "time",
  "venue",
  "city"
]
export const CHAPTERS = [
  {
    "id": "opening",
    "label": "Ganesha and invitation",
    "loop": [
      0.0,
      3.466666666666667
    ],
    "show": 2.1666666666666665
  },
  {
    "id": "bride",
    "label": "Bride",
    "loop": [
      3.466666666666667,
      7.466666666666667
    ],
    "show": 5.4
  },
  {
    "id": "groom",
    "label": "Groom",
    "loop": [
      7.466666666666667,
      11.466666666666667
    ],
    "show": 9.466666666666667
  },
  {
    "id": "ceremony",
    "label": "Ceremony",
    "loop": [
      11.466666666666667,
      17.466666666666665
    ],
    "show": 14.466666666666667
  },
  {
    "id": "venue",
    "label": "Venue",
    "loop": [
      17.466666666666665,
      23.466666666666665
    ],
    "show": 20.433333333333334
  },
  {
    "id": "closing",
    "label": "Save the date",
    "loop": [
      23.466666666666665,
      29.666666666666668
    ],
    "show": 27.6
  }
]
export const requiredKeys = () => FIELD_KEYS;
export const buildDetails = fields => fields;
export function validateFields(fields) {
  const errors = {};
  for (const key of FIELD_KEYS) {
    if (!fields[key]?.trim() || /[\u0000-\u001f\u007f]/.test(fields[key])) errors[key] = 'Check ' + key + '.';
  }
  return {errors};
}
