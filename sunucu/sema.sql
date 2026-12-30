create table ayar(ad text primary key, deger text not null);
create table oturum(ozet text primary key, bitis timestamptz not null);
create table deneme(tur text not null, ip text not null, zaman timestamptz not null default now());
create index deneme_i on deneme(tur,zaman);
create table istek(id int generated always as identity primary key, ad text not null default '', sanatci text not null default '', sarki text not null, bildirim text, okundu boolean not null default false, zaman timestamptz not null default now());
create table medya(id int generated always as identity primary key, tur text not null check(tur in('youtube','video','foto')), kaynak text not null, baslik text not null default '', hazir boolean not null default false, zaman timestamptz not null default now());
create table program(id text primary key, tur text not null, baslik text not null, tarih text not null, zaman timestamptz not null default now());
