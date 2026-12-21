-- 燈塔日誌每日 Email：記錄哪些快訊已經寄過，避免隔天重複寄。不存任何 Email（名單在 Resend）。
create table digest_runs (
  day        date primary key,                -- 台北時間的寄送日；一天只寄一次
  broadcast  text,                            -- Resend 的 broadcast id
  briefs     integer not null default 0,
  created_at timestamptz not null default now()
);
create table digest_sent (
  key        text primary key,                -- 快訊網址＋標題的雜湊
  day        date not null references digest_runs (day) on delete cascade
);
alter table digest_runs enable row level security;
alter table digest_sent enable row level security;
