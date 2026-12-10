/**
 * First-frame pinhole estimate for the supplied 1672 × 941 photograph.
 * Use PerspectiveCamera(fov, 1672/941, near, far), set position and up, then lookAt(target).
 * The four measured image points start at the far spine corner and continue clockwise.
 * Vectors use Three.js coordinates. H maps face coordinates (0..1, 0..1, top left origin)
 * into homogeneous source pixels. Keep the source aspect in a fitted viewport.
 * Reproduce with reference/analysis/calibrate.py. The camera is a geometric estimate.
 */
export const calibration = {
  "imageWidth": 1672,
  "imageHeight": 941,
  "bookWidth": 3.2,
  "bookDepth": 3.75908565959,
  "surfaceY": 0.1705,
  "fov": 9.05178240367,
  "position": [
    4.15412925946,
    12.9063794464,
    17.08790045578
  ],
  "target": [
    1.47389547412,
    0.1705,
    0.09525033196
  ],
  "up": [
    -0.0678724845,
    0.80345750507,
    -0.59148065344
  ],
  "cornersPx": [
    [
      533.0,
      145.0
    ],
    [
      1355.0,
      196.0
    ],
    [
      1274.0,
      823.0
    ],
    [
      332.0,
      752.0
    ]
  ],
  "maxErrorPx": 1.7323e-07,
  "unitFaceToPixels": [
    798.55273019945,
    -243.78699162454,
    533.0,
    47.60836540154,
    510.08488644081,
    145.0,
    -0.01730425816,
    -0.1288764808,
    1.0
  ]
};
