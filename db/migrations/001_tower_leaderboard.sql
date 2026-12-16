-- 蓋高樓排行榜。schema 由中控建好，連線時 search_path 已指到它，這裡不寫 schema 名稱。

-- 一台裝置一位玩家：key_hash 是瀏覽器隨機代碼的雜湊，不含任何個人資料。hidden = true 就不會出現在榜上。
create table tower_players (
  id         bigint generated always as identity primary key,
  key_hash   text not null unique,
  name       text not null check (char_length(name) between 1 and 12),
  hidden     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table tower_scores (
  id         bigint generated always as identity primary key,
  player_id  bigint not null references tower_players (id) on delete cascade,
  run_id     uuid not null unique,          -- 一局只能送一次
  floors     integer not null check (floors between 1 and 5000),
  ip_hash    text,                          -- 只用來限制送出次數，一天後清空
  created_at timestamptz not null default now()
);
create index tower_scores_player on tower_scores (player_id, floors desc, created_at);
create index tower_scores_created on tower_scores (created_at);
create index tower_scores_ip on tower_scores (ip_hash, created_at) where ip_hash is not null;

-- 只有這個系統自己的帳號（資料表擁有者）能存取；Supabase 的公開角色一律擋掉
alter table tower_players enable row level security;
alter table tower_scores enable row level security;
