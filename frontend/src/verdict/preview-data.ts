// Fictional readings for the cloud design preview. The ward and feeder labels
// are part of the example and never become report targets or official mappings.
export const sampleAreas = {
  Zindabazar: { ward: 14, on: 13, off: 2, age: 2 },
  Ambarkhana: { ward: 1, on: 2, off: 14, age: 1 },
  Upashahar: { ward: 22, on: 11, off: 1, age: 4 },
  Shibganj: { ward: 21, on: 1, off: 1, age: 42 },
  "Madina Market": { ward: 9, on: 1, off: 9, age: 3 },
  Tilagor: { ward: 20, on: 10, off: 1, age: 5 },
} as const;

export const sampleRain = [
  8, 10, 9, 8, 12, 17, 20, 18, 24, 30, 38, 51, 66, 72, 67, 52, 40, 34, 31, 23,
  16, 12, 9, 8,
];
