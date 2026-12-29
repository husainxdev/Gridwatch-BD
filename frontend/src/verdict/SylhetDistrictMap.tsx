import data from "./sylhet-map-data.json";
import { useLabels } from "./Controls";

const details = (locationId: string) => "/?location_id=" + locationId;

export function SylhetDistrictMap() {
  const { l, en } = useLabels();
  const formatArea = new Intl.NumberFormat(en ? "en-US" : "bn-BD", {
    maximumFractionDigits: 1,
  });
  const miles = (km2: number) => formatArea.format(km2 / 2.589988110336);
  const area = l("৩,৪৫২.০৭ বর্গকিমি", "3,452.07 km²");
  return (
    <svg
      className="verdict-sylhet-outline"
      viewBox="0 0 736 564"
      role="group"
      aria-labelledby="sylhet-district-name"
      aria-describedby="sylhet-district-summary"
    >
      <title id="sylhet-district-name">
        {l("সিলেট জেলার মানচিত্র", "Map of Sylhet district")}
      </title>
      <desc id="sylhet-district-summary">
        {l(
          "পিন বা এলাকার নাম চাপলে তথ্য খুলবে। জেলার আয়তন",
          "Select an area name or pin for details. District area:",
        )}{" "}
        {area}. District area: Sylhet District Administration (sylhet.gov.bd).
        Boundaries: Bangladesh Bureau of Statistics, UN OCHA COD-AB
        (https://data.humdata.org/dataset/cod-ab-bgd), CC BY-IGO. Individual
        areas are estimates from the mapped boundary polygons.
      </desc>
      <defs>
        <linearGradient id="sylhet-district-tone" x2="75%" y2="100%">
          <stop stopColor="#effaff" />
          <stop offset="1" stopColor="#b9dfeb" />
        </linearGradient>
        <clipPath id="sylhet-district-clip">
          <path d={data.outline} fillRule="evenodd" />
        </clipPath>
        <clipPath id="map-gowainghat-scene">
          <path
            d={data.regions.find((region) => region.en === "Gowainghat")?.d}
            fillRule="evenodd"
          />
        </clipPath>
      </defs>
      <path
        d={data.outline}
        fill="url(#sylhet-district-tone)"
        fillRule="evenodd"
      />
      <g
        clipPath="url(#sylhet-district-clip)"
        aria-hidden="true"
        pointerEvents="none"
      >
        <g
          className="sylhet-tea-watermark"
          transform="translate(105 178) scale(.55)"
          stroke="#35776a"
          strokeWidth="1.6"
          fill="none"
          opacity=".30"
        >
          <path
            d="M95 505Q165 446 231 444T416 408L426 537H95Z"
            fill="#5e9582"
            fillOpacity=".18"
            stroke="none"
          />
          {[0, 10, 21, 33, 47, 63].map((row) => (
            <path
              key={row}
              transform={`translate(0 ${row})`}
              d="M83 499Q151 452 223 444Q302 434 390 404"
            />
          ))}
        </g>
        <g
          className="sylhet-clock-watermark"
          transform="translate(132 166)"
          opacity=".31"
          stroke="#3f7790"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M-16 79H17M-13 74H14L11 28H-11L-13 74ZM-16 28H17L12 20H-11ZM-13 20V9H14V20M-17 9 0-2 18 9H-17Z"
            fill="#f1faff"
          />
          <circle cx=".5" cy="15" r="4.7" fill="none" />
          <path d="M.5 12v3l2 1M-5 43v16M6 43v16M-9 65h19" fill="none" />
        </g>
        <g
          className="sylhet-bridge-watermark"
          transform="translate(477 198)"
          fill="none"
          opacity=".28"
          stroke="#3f7790"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M0 41H110M7 37Q56-21 104 37M8 37H104M14 37L23 21L34 37L43 8L55 37L67 8L79 37L90 20L99 37M17 42v12M94 42v12" />
          <path d="M2 59q16-6 32 0t34 0t34 0" strokeWidth="1.3" />
        </g>
      </g>
      <g clipPath="url(#sylhet-district-clip)">
        {data.regions.map(
          ({ d, en, locationId }, i) =>
            d && (
              <a
                key={en}
                href={details(locationId)}
                tabIndex={-1}
                aria-hidden="true"
              >
                <path
                  className="sylhet-district-region"
                  data-region={en}
                  d={d}
                  fill={i % 2 === 0 ? "#77a9bf13" : "#ffffff24"}
                  fillRule="evenodd"
                  stroke="#598eaa"
                  strokeOpacity=".5"
                  strokeWidth="1.3"
                />
              </a>
            ),
        )}
      </g>
      <g
        clipPath="url(#map-gowainghat-scene)"
        pointerEvents="none"
        aria-hidden="true"
        className="sylhet-jaflong-scene"
      >
        <g
          transform="translate(249 156)"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M-61 16-26-19-7-2 12-29 55 16Z"
            fill="#729d8d"
            fillOpacity=".16"
            stroke="#4b8078"
            strokeOpacity=".45"
            strokeWidth="1.6"
          />
          <path
            d="M-61 16q26-8 59 0t61-1M-54 22q26-8 51 0t48 0M-47 30q18-6 34 0t41 1"
            fill="none"
            stroke="#4e91a7"
            opacity=".45"
            strokeWidth="1.7"
          />
          <g fill="#f6fcff" stroke="#77a1ac" opacity=".8">
            <ellipse cx="-34" cy="24" rx="6" ry="2.5" />
            <ellipse cx="-21" cy="27" rx="4.5" ry="2" />
            <ellipse cx="24" cy="21" rx="5.2" ry="2.2" />
            <ellipse cx="36" cy="27" rx="6.5" ry="2.4" />
            <ellipse cx="49" cy="22" rx="3.4" ry="1.8" />
          </g>
        </g>
      </g>
      <path
        d={data.outline}
        fill="none"
        stroke="#558ba6"
        strokeWidth="2.2"
        strokeLinejoin="round"
        pointerEvents="none"
      />
      <g textAnchor="middle">
        {data.regions.map(
          ({ en, bn, locationId, areaKm2, xy: [x, y], label }) => {
            const city =
              en === "Sylhet City" || en === "Sylhet City Corporation";

            const amount = miles(areaKm2) + " " + l("বর্গমাইল", "sq mi");
            return (
              <a
                key={en}
                href={details(locationId)}
                aria-label={
                  city
                    ? l("সিলেট শহর", "Sylhet City")
                    : `${l(bn, en)} ${amount}`
                }
                data-region={en}
                aria-description={city ? amount : undefined}
                className={
                  city ? "sylhet-district-city" : "sylhet-district-place"
                }
              >
                <g transform={`translate(${x} ${y})`} aria-hidden="true">
                  <circle className="sylhet-map-halo" r={city ? 18 : 10} />
                  {!city && <circle className="sylhet-map-pin" r={2} />}
                </g>

                <g
                  transform={`translate(${label[0]} ${label[1]})`}
                  className="sylhet-map-labels"
                >
                  <text style={{ fontSize: label[2] - 1.5 }}>
                    {city ? (
                      <>
                        <tspan
                          x="0"
                          y="-3"
                          textLength="25"
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {l("সিলেট", "Sylhet")}
                        </tspan>{" "}
                        <tspan
                          x="0"
                          y="9"
                          textLength="21"
                          lengthAdjust="spacingAndGlyphs"
                        >
                          {l("শহর", "City")}
                        </tspan>
                      </>
                    ) : (
                      l(bn, en)
                    )}
                  </text>{" "}
                  {!city && (
                    <text
                      className="sylhet-map-amount"
                      y={label[4]}
                      style={{ fontSize: Math.max(10, label[3] - 1) }}
                      aria-hidden="true"
                    >
                      {amount}
                    </text>
                  )}
                </g>
              </a>
            );
          },
        )}
      </g>
    </svg>
  );
}

export function DistrictList() {
  const { l } = useLabels();
  return (
    <details className="district-options">
      <summary>
        {l("তালিকা থেকে এলাকা বাছুন", "Choose an area from the list")}
      </summary>
      <ul>
        {data.regions.map(({ locationId, bn, en: english }) => (
          <li key={locationId}>
            <a href={details(locationId)}>{l(bn, english)}</a>
          </li>
        ))}
      </ul>
    </details>
  );
}
