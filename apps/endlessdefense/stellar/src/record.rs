//! Endless Defense record: score (`total`, never goes down, Stellar's
//! rule), wave, lives, gold and run stats. Both contracts compile this.

super::record! {
    pub struct Count {
        pub total: u64,
        pub wave: u64,
        pub lives: u64,
        pub gold: u64,
        pub kills: u64,
        pub leaked: u64,
        pub difficulty: u64,
        pub started: u64,
        pub finished: u64,
        pub towers: u64,
        pub commits: u64,
    }
}

pub fn wave_size(wave: u64, difficulty: u64) -> u64 {
    6 + wave * 2 + difficulty * 3
}

impl Count {
    pub fn new() -> Self {
        Self {
            total: 0, wave: 0, lives: 0, gold: 0, kills: 0, leaked: 0,
            difficulty: 1, started: 0, finished: 0, towers: 0, commits: 0,
        }
    }

    pub fn add(&mut self, amount: u64) {
        self.total += amount;
    }

    /// Start a fresh endless run. Score (`total`) is the lifetime best
    /// pace and never resets, so Stellar's never-goes-down rule holds.
    pub fn start(&mut self, difficulty: u64) {
        self.wave = 1;
        self.lives = 20;
        self.gold = 140;
        self.kills = 0;
        self.leaked = 0;
        self.difficulty = difficulty.min(2);
        self.started = 1;
        self.finished = 0;
        self.towers = 0;
    }

    /// Build a tower: 0 blaster 40, 1 frost 60, 2 cannon 90. False if broke.
    pub fn build(&mut self, kind: u64) -> bool {
        if self.started == 0 || self.finished != 0 { return false; }
        let cost = [40, 60, 90][(kind.min(2)) as usize];
        if self.gold < cost { return false; }
        self.gold -= cost;
        self.towers += 1;
        true
    }

    pub fn upgrade(&mut self) -> bool {
        if self.started == 0 || self.finished != 0 || self.gold < 60 { return false; }
        self.gold -= 60;
        true
    }

    /// The session contract settles a wave: bounds the reported result to
    /// the wave it issued, then pays gold, takes lives, adds score and
    /// issues the next, bigger wave. Endless until lives run out.
    pub fn wave_clear(&mut self, kills: u64, leaked: u64) {
        if self.started == 0 || self.finished != 0 { return; }
        let size = wave_size(self.wave, self.difficulty);
        let leaked = leaked.min(size);
        let kills = kills.min(size - leaked);
        self.kills += kills;
        self.leaked += leaked;
        self.lives = self.lives.saturating_sub(leaked);
        self.gold += kills * (4 + self.wave / 5) + 20 + self.wave * 2;
        let flawless = if leaked == 0 { 50 } else { 0 };
        self.total += kills * 10 * (self.difficulty + 1) + self.wave * 25 + flawless;
        if self.lives == 0 {
            self.finished = 1;
        } else {
            self.wave += 1;
        }
    }
}
