const palette: Record<string, string[]> = {
  portfolio: ["#ffbf88", "#ec5335", "AM / Design"],
  todo: ["#b8e6dd", "#087767", "Today"],
  notes: ["#ffe59c", "#9e6024", "Field notes"],
  chat: ["#bbb3fc", "#6042bf", "Studio chat"],
  store: ["#ffb4bf", "#bd3659", "Objects"],
  stream: ["#233653", "#caff59", "Midnight"],
  insights: ["#aedcff", "#1467d4", "Revenue"],
  board: ["#bacbff", "#4c54bc", "Sprint 07"],
  stay: ["#a6dbcc", "#12736e", "Hill House"],
};
export function Thumbnail({ slug }: { slug: string }) {
  const [bg, accent, label] = palette[slug] ?? ["#9ddff6", "#087ca6", "React"];
  const ink = "#172238";
  const box = (
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    r = 4,
  ) => <rect x={x} y={y} width={w} height={h} rx={r} fill={color} />;
  const title = (
    x: number,
    y: number,
    value: string,
    size = 12,
    color = ink,
  ) => (
    <text x={x} y={y} fill={color} fontSize={size} fontWeight={700}>
      {value}
    </text>
  );
  const line = (x: number, y: number, w: number) => box(x, y, w, 4, "#cbd4de");
  const dots = [0, 1, 2];
  return (
    <svg
      viewBox="0 0 320 156"
      style={{ width: "100%", borderRadius: 7, marginBottom: 5 }}
      aria-hidden="true"
    >
      {box(0, 0, 320, 156, bg, 0)}
      <g fill="none" stroke="white" opacity=".35">
        {[70, 84, 98, 112, 126].map((r) => (
          <circle key={r} cx={275} cy={25} r={r} />
        ))}
      </g>
      <path d="M0 156V90L180 156" fill={accent} opacity=".3" />
      <g transform="rotate(-4 160 80)">
        {box(51, 26, 222, 121, "#15264322", 9)}
        {box(49, 20, 222, 121, slug === "stream" ? "#10192c" : "white", 9)}
        {dots.map((i) => (
          <circle
            key={i}
            cx={62 + i * 8}
            cy={31}
            r={2.4}
            fill={i ? "#cad3df" : accent}
          />
        ))}
        {title(62, 54, label, 13, slug === "stream" ? "white" : ink)}
        {slug === "portfolio" ? (
          <>
            {title(62, 81, "Hi, I’m Ava.", 19)}
            {line(62, 89, 90)}
            {line(62, 97, 63)}
            {box(62, 111, 47, 12, accent, 6)}
            {box(180, 41, 75, 87, "#ffd998", 36)}
            <circle fill={ink} cx="216" cy="76" r="26" />
            <path d="M194 127Q194 97 218 97Q243 97 245 127" fill={accent} />
            <path
              d="M202 73Q220 69 222 58L233 74V86Q218 106 202 86"
              fill="#fdaf86"
            />
            <path
              d="M210 76v3m14-3v3m-10 7q4 4 8 0"
              stroke={ink}
              strokeWidth="2"
              fill="none"
            />
          </>
        ) : slug === "insights" ? (
          <>
            {title(62, 87, "₹24,860", 18)}
            {title(62, 104, "+18.4%", 11, "#087767")}
            {[19, 28, 24, 45, 35, 56, 70].map((h, i) => (
              <g key={i}>
                {box(161 + 14 * i, 125 - h, 10, h, i % 2 ? bg : accent, 2)}
              </g>
            ))}
          </>
        ) : slug === "stay" ? (
          <>
            {box(62, 63, 93, 64, bg)}
            <circle cx="128" cy="79" r="10" fill="#fff2b1" />
            <path d="M62 119L96 76L130 127H62" fill={accent} />
            <path d="M80 127L131 94L155 118V127" fill={ink} />
            {Array.from({ length: 15 }, (_, i) => (
              <g key={i}>
                {box(
                  168 + (i % 5) * 18,
                  65 + Math.floor(i / 5) * 21,
                  15,
                  16,
                  i > 5 && i < 9 ? accent : "#e7eff1",
                  3,
                )}
                {title(
                  170 + (i % 5) * 18,
                  76 + Math.floor(i / 5) * 21,
                  String(i + 10),
                  8,
                  i > 5 && i < 9 ? "white" : ink,
                )}
              </g>
            ))}
          </>
        ) : slug === "stream" ? (
          <>
            {box(62, 63, 194, 61, "#384476")}
            <path d="M62 123L125 73L173 116L217 80L256 123" fill="#171e3f" />
            <circle cx="159" cy="91" r="16" fill={accent} />
            <path d="M155 83L167 91L155 99" fill={ink} />
            {box(66, 119, 79, 3, accent)}
          </>
        ) : slug === "todo" || slug === "chat" ? (
          dots.map((i) => (
            <g
              key={i}
              transform={
                "translate(" +
                (i === 1 && slug === "chat" ? 116 : 62) +
                " " +
                (63 + i * 23) +
                ")"
              }
            >
              {box(
                0,
                0,
                slug === "chat" ? 138 : 194,
                18,
                i === 1 ? accent : "#edf1f6",
                7,
              )}
              {box(22, 7, 66 + i * 14, 4, i === 1 ? "white" : "#a2aebf")}
              <circle cx="11" cy="9" r="5" fill={i === 1 ? bg : accent} />
            </g>
          ))
        ) : ["store", "board", "notes"].includes(slug) ? (
          dots.map((i) => (
            <g key={i} transform={"translate(" + (62 + i * 66) + " 63)"}>
              {box(0, 0, 60, 65, [bg, "#e4e9ff", "#fbe2cb"][i])}
              {slug === "store" ? (
                <>
                  <path d="M18 23H42L45 48H15Z" fill={i === 1 ? ink : accent} />
                  <path
                    d="M23 24V19a7 7 0 1 1 14 0V24"
                    stroke={ink}
                    strokeWidth={2}
                    fill="none"
                  />
                </>
              ) : (
                <>
                  {box(6, 7, 25, 5, accent)}
                  {[0, 1, 2].slice(i === 1 ? 1 : 0).map((j) => (
                    <g key={j}>
                      {box(6, 17 + j * 15, 48, 12, "white")}
                      {line(10, 21 + j * 15, 25 + i * 5)}
                    </g>
                  ))}
                </>
              )}
            </g>
          ))
        ) : (
          <g stroke={accent} fill="none" strokeWidth={3}>
            {dots.map((i) => (
              <ellipse
                key={i}
                cx="163"
                cy="82"
                rx="50"
                ry="18"
                transform={"rotate(" + i * 60 + " 163 82)"}
              />
            ))}
            <circle cx="163" cy="82" r="6" fill={accent} />
          </g>
        )}
      </g>
    </svg>
  );
}
