import {
	Color,
	EventsSDK,
	GameState,
	LocalPlayer,
	Menu,
	RendererSDK,
	GUIInfo,
	Vector2,
	Rectangle,
	TextFlags,
	item_armlet,
	Hero,
	Unit,
	Modifier,
	TrackingProjectile,
	modifier_ice_blast,
	modifier_doom_bringer_doom
} from "github.com/octarine-public/wrapper/index"

// ═══════════════════════════════════════════════════════════════════════════════
//  ТАБЛИЦА DoT МОДИФИКАТОРОВ → tickInterval (секунды)
//  Источник: game/scripts/npc/npc_abilities.txt (патч 7.37)
// ═══════════════════════════════════════════════════════════════════════════════
const DOT_TICK_TABLE = new Map<string, number>([
	// Viper
	["modifier_viper_poison_attack",                   1.0],
	["modifier_viper_corrosive_skin",                  1.0],
	["modifier_viper_vipers_strike_slow",              1.0],
	// Venomancer
	["modifier_venomancer_poison_nova",                1.0],
	["modifier_venomancer_venomous_gale",              3.0],
	["modifier_venomancer_poison_sting",               1.0],
	// Ogre Magi
	["modifier_ogre_magi_ignite",                      0.5],
	// Jakiro
	["modifier_jakiro_dual_breath_burn",               1.0],
	["modifier_jakiro_liquid_fire_slow",               1.0],
	// Huskar
	["modifier_burning_spear_enemy",                   1.0],
	// Queen of Pain
	["modifier_queenofpain_shadow_strike",             3.0],
	// Dark Seer
	["modifier_dark_seer_ion_shell",                   0.5],
	// Enigma
	["modifier_enigma_malefice_tick",                  0.5],
	// Batrider
	["modifier_batrider_flamebreak",                   1.0],
	["modifier_batrider_sticky_napalm",                1.0],
	// Doom
	["modifier_doom_bringer_doom",                     1.0],
	// Necrophos
	["modifier_necrolyte_heartstopper_aura_effect",    0.5],
	// Shadow Demon
	["modifier_shadow_demon_shadow_poison",            1.0],
	// Oracle
	["modifier_oracle_purifying_flames",               1.0],
	// Warlock
	["modifier_warlock_shadow_word",                   1.0],
	// Abaddon
	["modifier_abaddon_frostmourne",                   1.0],
	// Sand King
	["modifier_sandking_caustic_finale",               1.0],
	// Weaver
	["modifier_weaver_the_swarm_leech",                1.0],
	// Phoenix
	["modifier_phoenix_icarus_dive_slow",              0.5],
	// Drow Ranger
	["modifier_drow_ranger_frost_arrows_slow",         1.0],
	// Broodmother
	["modifier_broodmother_poison_sting",              1.0],
	// Legion Commander
	["modifier_legion_commander_duel",                 1.0],
	// Leshrac
	["modifier_leshrac_pulse_nova",                    0.5],
	// Lina
	["modifier_lina_laguna_blade",                     1.0],
	// Bristleback
	["modifier_bristleback_quill_spray",               1.0],
	// Underlord
	["modifier_abyssal_underlord_firestorm_burn",      0.5],
	// Pugna
	["modifier_pugna_nether_ward_feedback",            1.0],
	// Zeus
	["modifier_zuus_lightning_bolt",                   1.0],
	// Undying
	["modifier_undying_decay",                         1.0],
	// Bane
	["modifier_bane_fiends_grip",                      0.5],
	// Terrorblade
	["modifier_terrorblade_reflection_debuff",         1.0],
	// Slark
	["modifier_slark_dark_pact_damage",                0.25],
	// Windranger
	["modifier_windrunner_windrun",                    1.0],
])

// ═══════════════════════════════════════════════════════════════════════════════
//  HARD CC: способности которые стунят/хексят/слипят/таунтят
//  При начале каст-анимации или появлении снаряда → включить армлет
// ═══════════════════════════════════════════════════════════════════════════════
const HARD_CC_ABILITIES = new Set<string>([
	// Instant / Point CC
	"lion_voodoo",
	"shadow_shaman_voodoo",
	"lion_impale",
	"shadow_shaman_shackles",
	"axe_berserkers_call",
	"legion_commander_duel",
	"bane_nightmare",
	"bane_fiends_grip",
	"enigma_black_hole",
	"faceless_void_chronosphere",
	"batrider_flaming_lasso",
	"magnataur_reverse_polarity",
	"tidehunter_ravage",
	"elder_titan_echo_stomp",
	"puck_dream_coil",
	"jakiro_ice_path",
	"kunkka_torrent",
	"lina_light_strike_array",
	"earthshaker_fissure",
	"earthshaker_echo_slam",
	"sandking_burrowstrike",
	"primal_beast_pulverize",
	"mars_spear",
	"dawnbreaker_solar_guardian",
	"nyx_assassin_impale",
	"tiny_avalanche",
	"tidehunter_gush",
	// Projectile CC
	"sven_storm_bolt",
	"dragon_knight_dragon_tail",
	"skeleton_king_hellfire_blast",
	"ogre_magi_fireblast",
	"centaur_hoof_stomp",
	"storm_spirit_electric_vortex",
	"chaos_knight_chaos_bolt",
	"night_stalker_void",
	"ancient_apparition_ice_vortex",
	"snapfire_scatterblast",
	"mars_gods_rebuke",
])

// ═══════════════════════════════════════════════════════════════════════════════
//  CC МОДИФИКАТОРЫ: при появлении → заблокировать переключение армлета
// ═══════════════════════════════════════════════════════════════════════════════
const CC_MODIFIER_NAMES = new Set<string>([
	"modifier_stunned",
	"modifier_hexed",
	"modifier_slept",
	"modifier_bane_nightmare",
	"modifier_bane_nightmare_invulnerable",
	"modifier_bane_fiends_grip",
	"modifier_legion_commander_duel",
	"modifier_axe_berserkers_call",
	"modifier_faceless_void_chronosphere_freeze",
	"modifier_enigma_black_hole_pull",
	"modifier_batrider_flaming_lasso",
	"modifier_magnataur_reverse_polarity",
	"modifier_tidehunter_ravage",
	"modifier_ancient_apparition_ice_vortex",
	"modifier_puck_dream_coil_pull",
])

// ─── Состояние одного DoT трекера ─────────────────────────────────────────────
interface DotTracker {
	readonly tickInterval: number   // интервал тика (сек) из таблицы
	lastTickTime:          number   // gameTime последнего наблюдённого тика
	lastTickDamage:        number   // урон зафиксированного тика
	confidence:            number   // подтверждённых тиков подряд (макс 8)
}

// ─── Снаряд летящий к герою ───────────────────────────────────────────────────
interface TrackedProjectile {
	impactTime: number   // gameTime + TTI
	damage:     number   // оценочный урон
	isCC:       boolean  // является ли CC
	handled:    boolean  // уже обработан (не абузить повторно)
}

// ═══════════════════════════════════════════════════════════════════════════════
new (class ArmletAbuse {

	// ─── Menu ─────────────────────────────────────────────────────────────
	private readonly entry = Menu.AddEntry("Armlet Abuse")

	private readonly stateToggle = this.entry.AddToggle(
		"Enable", true, "Включить/выключить скрипт"
	)
	private readonly hpThreshold = this.entry.AddSlider(
		"HP Threshold", 250, 50, 600, 0,
		"Порог HP для абуза армлета"
	)
	private readonly pingOverride = this.entry.AddSlider(
		"Ping Override (ms)", 0, 0, 300, 0,
		"0 = брать из GameState.Ping. Задай вручную при нестабильном пинге."
	)
	private readonly onDelayMs = this.entry.AddSlider(
		"ON Delay (ms)", 12, 5, 50, 0,
		"Задержка между OFF и ON. 10–15мс оптимально."
	)
	private readonly dotProtection = this.entry.AddToggle(
		"DoT Protection", true, "Безопасное окно + ретогл по DoT-тикам"
	)
	private readonly projProtection = this.entry.AddToggle(
		"Projectile Protection", true, "Ретогл после регистрации урона снаряда"
	)
	private readonly meleeProtection = this.entry.AddToggle(
		"Melee Protection", true, "Ретогл при ударе ближника"
	)
	private readonly ccProtection = this.entry.AddToggle(
		"Hard CC Protection", true, "Включить армлет перед CC; заблокировать во время CC"
	)
	private readonly showHud = this.entry.AddToggle(
		"Show HUD", true, "Показывать статус над головой героя"
	)

	// ─── Сетевые константы ────────────────────────────────────────────────
	/** 1 серверный тик = 1/30 с = 33.33мс */
	private readonly ONE_TICK    = 1.0 / 30.0
	/** Безопасный запас поверх пинга + тика (сек) */
	private readonly SAFETY_PAD  = 0.015
	/** Кулдаун между абузами */
	private readonly RETOGGLE_CD = 0.5

	// ─── Ping getter ──────────────────────────────────────────────────────
	private get pingSec(): number {
		const ov = this.pingOverride.value
		return (ov > 0 ? ov : (GameState.Ping ?? 60)) / 1000
	}

	/**
	 * Unsafe window (сек) — минимальное время которое нужно иметь ДО
	 * следующего тика чтобы безопасно выключить армлет.
	 * = ONE_TICK + ping + SAFETY_PAD
	 */
	private get unsafeWindowSec(): number {
		return this.ONE_TICK + this.pingSec + this.SAFETY_PAD
	}

	/**
	 * Полный цикл переключения (сек) — время от OFF до получения ON сервером.
	 * = 2 * ONE_TICK + ping
	 */
	private get fullCycleSec(): number {
		return 2.0 * this.ONE_TICK + this.pingSec
	}

	// ─── Состояние OFF→ON pipeline ────────────────────────────────────────
	/** OFF уже отправлен, ждём момента для ON */
	private pendingOn     = false
	private pendingOnTime = 0

	// ─── Cooldown ─────────────────────────────────────────────────────────
	private retoggleCdTime  = 0
	private lastAbuseTime   = 0
	private lastAbuseReason = ""

	// ─── Per-modifier DoT трекеры ─────────────────────────────────────────
	/**
	 * Ключ: имя модификатора (из DOT_TICK_TABLE).
	 * Создаётся в OnModifierCreated, удаляется в OnModifierDestroyed.
	 * Обновляется в UpdateDotTrackers при падении HP в нужное время.
	 */
	private readonly dotTrackers = new Map<string, DotTracker>()

	// ─── EMA фолбэк (для неизвестных DoT) ────────────────────────────────
	private prevHP  = 0
	private dotRate = 0
	private readonly DOT_ALPHA = 0.35
	// Глобальный тик-трекер (фолбэк если модификатор не в таблице)
	private fallbackLastDropTime   = 0
	private fallbackLastDropAmount = 0
	private fallbackTickInterval   = 0
	private fallbackConfidence     = 0
	private readonly FALLBACK_TOLERANCE = 0.12

	// ─── CC ───────────────────────────────────────────────────────────────
	/** Время до которого все переключения заблокированы из-за CC */
	private ccLockedUntil   = 0
	/** В следующем тике принудительно включить армлет */
	private forceArmletOn   = false

	// ─── Снаряды ──────────────────────────────────────────────────────────
	private readonly trackedProjs = new Map<number, TrackedProjectile>()

	// ─── Ближники ─────────────────────────────────────────────────────────
	private readonly pendingMelee = new Map<Unit, { damage: number; impactTime: number }>()

	// ─────────────────────────────────────────────────────────────────────
	constructor() {
		EventsSDK.on("PostDataUpdate",              this.OnPostDataUpdate.bind(this))
		EventsSDK.on("Draw",                        this.OnDraw.bind(this))
		EventsSDK.on("TrackingProjectileCreated",   this.OnProjCreated.bind(this))
		EventsSDK.on("TrackingProjectileDestroyed", this.OnProjDestroyed.bind(this))
		EventsSDK.on("AttackStarted",               this.OnAttackStarted.bind(this))
		EventsSDK.on("AttackEnded",                 this.OnAttackEnded.bind(this))
		EventsSDK.on("ModifierCreated",             this.OnModifierCreated.bind(this))
		EventsSDK.on("ModifierDestroyed",           this.OnModifierDestroyed.bind(this))
		EventsSDK.on("UnitAnimation",               this.OnUnitAnimation.bind(this))
		EventsSDK.on("GameEnded",                   this.OnGameEnded.bind(this))
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  MAIN TICK
	// ═══════════════════════════════════════════════════════════════════════
	private OnPostDataUpdate(dt: number): void {
		if (!this.stateToggle.value) { this.FullReset(); return }

		const hero = LocalPlayer?.Hero
		if (hero === undefined || !hero.IsAlive) { this.FullReset(); return }

		const armlet   = this.FindArmlet(hero)
		const gameTime = GameState.RawGameTime
		const hp       = hero.HP

		// ── 1. Обновить DoT трекеры (всегда, даже при кулдауне) ──────────
		if (this.dotProtection.value) {
			this.UpdateDotTrackers(hp, dt, gameTime)
		}
		this.prevHP = hp

		// ── 2. Отложенный ON ─────────────────────────────────────────────
		if (this.pendingOn && gameTime >= this.pendingOnTime) {
			this.pendingOn = false
			if (
				armlet !== undefined &&
				!this.IsUnderCC(hero) &&
				gameTime >= this.ccLockedUntil
			) {
				hero.CastToggle(armlet, false, true)  // ← ON
			}
		}

		if (armlet === undefined) return

		// ── 3. Принудительный ON перед CC ────────────────────────────────
		if (this.forceArmletOn) {
			this.forceArmletOn = false
			if (!armlet.IsToggled && this.ccProtection.value) {
				hero.CastToggle(armlet, false, true)
			}
		}

		// ── 4. CC блокировка ─────────────────────────────────────────────
		if (this.IsUnderCC(hero) || gameTime < this.ccLockedUntil) return

		// ── 5. Общие гарды ───────────────────────────────────────────────
		if (gameTime < this.retoggleCdTime)    return
		if (!armlet.IsToggled)                 return
		if (armlet.IsMuted)                    return
		if (!this.CanToggle(hero))             return
		if (this.HasHardBlockDebuff(hero))     return

		const threshold = this.hpThreshold.value

		// ── 6. БЕЗОПАСНОЕ ОКНО DoT ───────────────────────────────────────
		//
		// Запрещаем выключение армлета если хотя бы один DoT тикнет
		// раньше чем истечёт unsafeWindowSec с этого момента.
		// Разрешаем ТОЛЬКО сразу после тика (timeUntilNext > unsafeWindowSec).
		//
		if (this.dotProtection.value && this.IsInsideUnsafeWindow(gameTime)) {
			return
		}

		// ── 7. Снаряд с малым TTI — ждём пока не прилетит ────────────────
		if (this.projProtection.value && this.HasImmminentProjectile(hp, threshold, gameTime)) {
			return
		}

		// ── 8. Триггеры абуза ────────────────────────────────────────────

		// A: HP уже ниже порога
		if (hp <= threshold) {
			this.DoAbuse(hero, armlet, gameTime, "Low HP")
			return
		}

		// B: ближник нанесёт смертельный удар
		const meleeDmg = this.GetPendingMelee(gameTime)
		if (meleeDmg > 0 && hp - meleeDmg <= threshold) {
			this.DoAbuse(hero, armlet, gameTime, `Melee ~${Math.floor(meleeDmg)}`)
			return
		}

		// C: предстоящий DoT тик убьёт
		if (this.dotProtection.value) {
			const dotReason = this.GetDeadlyDotTick(hp, threshold, gameTime)
			if (dotReason !== null) {
				this.DoAbuse(hero, armlet, gameTime, dotReason)
				return
			}
			// EMA фолбэк
			if (this.dotRate > 0 && hp - this.dotRate * dt <= threshold) {
				this.DoAbuse(hero, armlet, gameTime, `EMA ~${Math.floor(this.dotRate)}/s`)
			}
		}
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  ЯДРО АБУЗА
	//  OFF отправляется немедленно.
	//  ON отправляется через onDelayMs мс (планируется через pendingOn).
	//  Это гарантирует что сервер обработает OFF и ON как два разных тика.
	// ═══════════════════════════════════════════════════════════════════════
	private DoAbuse(hero: Hero, armlet: item_armlet, gameTime: number, reason: string): void {
		hero.CastToggle(armlet, false, true)          // OFF — немедленно

		this.pendingOn     = true
		this.pendingOnTime = gameTime + this.onDelayMs.value / 1000  // ON через N мс

		this.retoggleCdTime  = gameTime + this.RETOGGLE_CD
		this.lastAbuseTime   = gameTime
		this.lastAbuseReason = reason
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  DoT ТРЕКИНГ ПО МОДИФИКАТОРАМ
	// ═══════════════════════════════════════════════════════════════════════

	/**
	 * Вызывается каждый PostDataUpdate.
	 * Для каждого активного трекера проверяем: ожидается ли тик сейчас?
	 * Если HP упал и gameTime ≈ nextExpectedTick — фиксируем тик.
	 */
	private UpdateDotTrackers(currentHP: number, dt: number, gameTime: number): void {
		if (this.prevHP === 0 || dt <= 0) return

		const drop = this.prevHP - currentHP

		// EMA обновление
		if (drop > 0) {
			this.dotRate = this.DOT_ALPHA * (drop / dt) + (1 - this.DOT_ALPHA) * this.dotRate
		} else {
			this.dotRate *= (1 - this.DOT_ALPHA)
		}

		// Значимый дроп HP (5..1200)
		if (drop < 5 || drop > 1200) return

		// ─ Per-modifier трекинг ─────────────────────────────────────────
		for (const [, tracker] of this.dotTrackers) {
			if (tracker.lastTickTime <= 0) {
				// Первый тик — просто зафиксировать
				tracker.lastTickTime   = gameTime
				tracker.lastTickDamage = drop
				tracker.confidence     = 1
				continue
			}

			const expectedNext = tracker.lastTickTime + tracker.tickInterval
			// Допуск: ±30% от интервала тика
			const tolerance = tracker.tickInterval * 0.30

			if (Math.abs(gameTime - expectedNext) <= tolerance) {
				tracker.lastTickTime   = gameTime
				tracker.lastTickDamage = Math.max(tracker.lastTickDamage * 0.7 + drop * 0.3, drop)
				tracker.confidence     = Math.min(tracker.confidence + 1, 8)
			}
		}

		// ─ Фолбэк глобальный трекер (для модификаторов не в таблице) ────
		if (this.fallbackLastDropTime > 0) {
			const interval = gameTime - this.fallbackLastDropTime
			if (interval >= 0.25 && interval <= 3.5) {
				if (
					this.fallbackTickInterval > 0 &&
					Math.abs(interval - this.fallbackTickInterval) <= this.FALLBACK_TOLERANCE
				) {
					this.fallbackConfidence++
					this.fallbackTickInterval = this.fallbackTickInterval * 0.7 + interval * 0.3
				} else {
					this.fallbackTickInterval  = interval
					this.fallbackConfidence    = 1
				}
			} else {
				this.fallbackTickInterval = 0
				this.fallbackConfidence   = 0
			}
		}
		this.fallbackLastDropTime   = gameTime
		this.fallbackLastDropAmount = drop
	}

	/**
	 * Возвращает true если хотя бы один DoT тикнет
	 * в следующие unsafeWindowSec секунд.
	 *
	 * «Безопасное окно» открыто только сразу ПОСЛЕ тика:
	 * timeUntilNext ≥ unsafeWindowSec (не успеет тикнуть пока мы переключаемся).
	 */
	private IsInsideUnsafeWindow(gameTime: number): boolean {
		const unsafe = this.unsafeWindowSec

		// Проверяем per-modifier трекеры
		for (const [, t] of this.dotTrackers) {
			if (t.confidence < 1 || t.lastTickTime <= 0) continue
			const timeUntilNext = (t.lastTickTime + t.tickInterval) - gameTime
			// Опасно: следующий тик наступит раньше чем успеет пройти unsafe-окно
			if (timeUntilNext >= 0 && timeUntilNext < unsafe) return true
		}

		// Фолбэк трекер
		if (this.fallbackConfidence >= 2 && this.fallbackLastDropTime > 0) {
			const timeUntilNext = (this.fallbackLastDropTime + this.fallbackTickInterval) - gameTime
			if (timeUntilNext >= 0 && timeUntilNext < unsafe) return true
		}

		return false
	}

	/**
	 * Возвращает строку-причину если предстоящий тик любого DoT убьёт героя,
	 * иначе null.
	 */
	private GetDeadlyDotTick(hp: number, threshold: number, gameTime: number): string | null {
		const lookahead = this.unsafeWindowSec * 3  // смотрим чуть дальше unsafe-окна

		for (const [name, t] of this.dotTrackers) {
			if (t.confidence < 1 || t.lastTickDamage <= 0) continue
			const timeUntilNext = (t.lastTickTime + t.tickInterval) - gameTime
			if (timeUntilNext >= 0 && timeUntilNext <= lookahead) {
				if (hp - t.lastTickDamage <= threshold) {
					const shortName = name.replace("modifier_", "").slice(0, 22)
					return `DoT:${shortName} ~${Math.floor(t.lastTickDamage)} in ${timeUntilNext.toFixed(2)}s`
				}
			}
		}

		// Фолбэк
		if (this.fallbackConfidence >= 2 && this.fallbackLastDropTime > 0 && this.fallbackLastDropAmount > 0) {
			const timeUntilNext = (this.fallbackLastDropTime + this.fallbackTickInterval) - gameTime
			if (timeUntilNext >= 0 && timeUntilNext <= lookahead) {
				if (hp - this.fallbackLastDropAmount <= threshold) {
					return `DoT(FB) ~${Math.floor(this.fallbackLastDropAmount)} in ${timeUntilNext.toFixed(2)}s`
				}
			}
		}

		return null
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  MODIFIER EVENTS
	// ═══════════════════════════════════════════════════════════════════════
	private OnModifierCreated(modifier: Modifier): void {
		if (!this.stateToggle.value) return

		const hero = LocalPlayer?.Hero
		if (hero === undefined || modifier.Parent !== hero) return

		const name     = modifier.Name
		const gameTime = GameState.RawGameTime

		// ─ DoT трекер ──────────────────────────────────────────────────
		const tickInterval = DOT_TICK_TABLE.get(name)
		if (tickInterval !== undefined) {
			this.dotTrackers.set(name, {
				tickInterval,
				lastTickTime:   gameTime,
				lastTickDamage: 0,
				confidence:     0
			})
		}

		// ─ CC — принудительно включить армлет и заблокировать ──────────
		if (this.ccProtection.value && CC_MODIFIER_NAMES.has(name)) {
			const armlet = this.FindArmlet(hero)

			// Включить армлет если выключен (даёт +550 HP буфер)
			if (armlet !== undefined && !armlet.IsToggled) {
				hero.CastToggle(armlet, false, true)
			}

			// Блокируем переключение на время CC
			const duration = modifier.Duration > 0 ? modifier.Duration : 5.0
			this.ccLockedUntil   = Math.max(this.ccLockedUntil, gameTime + duration)
			this.pendingOn       = false  // отменить отложенный ON — команды не пройдут
		}
	}

	private OnModifierDestroyed(modifier: Modifier): void {
		const hero = LocalPlayer?.Hero
		if (hero === undefined || modifier.Parent !== hero) return

		const name = modifier.Name

		// Удалить DoT трекер
		this.dotTrackers.delete(name)

		// Снять CC блокировку если всех CC-дебаффов больше нет
		if (CC_MODIFIER_NAMES.has(name)) {
			const stillLocked = [...CC_MODIFIER_NAMES].some(
				n => hero.GetBuffByName(n) !== undefined
			)
			if (!stillLocked) this.ccLockedUntil = 0
		}
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  PROJECTILE TRACKING
	// ═══════════════════════════════════════════════════════════════════════
	private OnProjCreated(proj: TrackingProjectile): void {
		if (!this.stateToggle.value) return

		const hero = LocalPlayer?.Hero
		if (hero === undefined || !hero.IsAlive || proj.Target !== hero) return

		const gameTime = GameState.RawGameTime
		const src      = proj.Source

		// Урон снаряда
		let damage = hero.HP  // консервативно — считаем смертельным
		if (src instanceof Unit && proj.IsAttack) {
			damage = src.AttackDamageAverage * (1 - hero.DamageResist)
		}

		// TTI = дистанция / скорость
		const speed    = proj.Speed > 10 ? proj.Speed : 900
		const dist     = proj.Position.Distance2D(hero.Position)
		const tti      = dist / speed
		const impactTime = gameTime + tti

		// CC снаряд?
		const abilityName = proj.Ability?.Name ?? ""
		const isCC = HARD_CC_ABILITIES.has(abilityName)

		this.trackedProjs.set(proj.ID, {
			impactTime,
			damage,
			isCC,
			handled: false
		})

		// CC снаряд летит к нам → запланировать принудительное включение армлета
		if (isCC && this.ccProtection.value) {
			this.forceArmletOn = true
		}
	}

	/**
	 * Снаряд долетел — это момент РЕГИСТРАЦИИ урона на сервере.
	 * Именно здесь абузим: урон уже учтён сервером, можно делать OFF+ON.
	 */
	private OnProjDestroyed(proj: TrackingProjectile): void {
		const data = this.trackedProjs.get(proj.ID)
		this.trackedProjs.delete(proj.ID)

		if (data === undefined || data.isCC || data.handled) return
		if (!this.projProtection.value || !this.stateToggle.value) return

		const hero = LocalPlayer?.Hero
		if (hero === undefined || !hero.IsAlive) return

		const armlet   = this.FindArmlet(hero)
		const gameTime = GameState.RawGameTime

		if (
			armlet !== undefined &&
			armlet.IsToggled &&
			!armlet.IsMuted &&
			this.CanToggle(hero) &&
			!this.HasHardBlockDebuff(hero) &&
			!this.IsUnderCC(hero) &&
			gameTime >= this.retoggleCdTime &&
			// Не в unsafe DoT окне
			(!this.dotProtection.value || !this.IsInsideUnsafeWindow(gameTime)) &&
			hero.HP - data.damage <= this.hpThreshold.value
		) {
			data.handled = true
			this.DoAbuse(hero, armlet, gameTime, `Proj impact ~${Math.floor(data.damage)}`)
		}
	}

	/**
	 * Есть ли снаряд с TTI < fullCycleSec (не успеем завершить OFF+ON)?
	 * Если да — блокируем OFF, ждём пока прилетит, абузим в OnProjDestroyed.
	 */
	private HasImmminentProjectile(hp: number, threshold: number, gameTime: number): boolean {
		for (const [, data] of this.trackedProjs) {
			if (data.isCC || data.handled) continue
			const tti = data.impactTime - gameTime
			if (tti >= 0 && tti < this.fullCycleSec) {
				if (hp - data.damage <= threshold) return true
			}
		}
		return false
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  MELEE PROTECTION
	// ═══════════════════════════════════════════════════════════════════════
	private OnAttackStarted(attacker: Unit, target: Unit): void {
		if (!this.stateToggle.value || !this.meleeProtection.value) return

		const hero = LocalPlayer?.Hero
		if (hero === undefined || !hero.IsAlive) return
		if (attacker.IsRanged || target !== hero || !attacker.IsEnemy(hero)) return

		const castPoint  = attacker.AttackPoint ?? 0.3
		const damage     = attacker.AttackDamageMax * (1 - hero.DamageResist)
		const impactTime = GameState.RawGameTime + castPoint

		this.pendingMelee.set(attacker, { damage, impactTime })

		const armlet   = this.FindArmlet(hero)
		const gameTime = GameState.RawGameTime

		if (
			armlet === undefined ||
			!armlet.IsToggled ||
			armlet.IsMuted ||
			!this.CanToggle(hero) ||
			this.HasHardBlockDebuff(hero) ||
			this.IsUnderCC(hero) ||
			gameTime < this.retoggleCdTime ||
			(this.dotProtection.value && this.IsInsideUnsafeWindow(gameTime))
		) return

		const total = this.GetPendingMelee(gameTime)
		if (hero.HP - total <= this.hpThreshold.value) {
			this.DoAbuse(hero, armlet, gameTime, `Melee ~${Math.floor(damage)}`)
		}
	}

	private OnAttackEnded(attacker: Unit, isCancelled: boolean): void {
		if (isCancelled) this.pendingMelee.delete(attacker)
	}

	private GetPendingMelee(gameTime: number): number {
		let total = 0
		for (const [unit, data] of this.pendingMelee) {
			if (gameTime <= data.impactTime) {
				total += data.damage
			} else {
				this.pendingMelee.delete(unit)
			}
		}
		return total
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  UNIT ANIMATION — предиктивная CC защита по каст-анимации
	// ═══════════════════════════════════════════════════════════════════════
	/**
	 * Сигнатура Octarine: UnitAnimation(unit, seqNum, playRate, castPoint, activity, animName)
	 * activity 1301–1310 = ACT_DOTA_CAST_ABILITY_1..10
	 */
	private OnUnitAnimation(
		unit:      Unit,
		_seq:      number,
		_rate:     number,
		_cp:       number,
		activity:  number,
		_anim:     string
	): void {
		if (!this.stateToggle.value || !this.ccProtection.value) return

		const hero = LocalPlayer?.Hero
		if (hero === undefined || !hero.IsAlive) return
		if (!(unit instanceof Hero)) return
		if (!unit.IsEnemy(hero)) return

		// Только каст-анимации
		if (activity < 1301 || activity > 1310) return

		for (const ab of unit.Spells) {
			if (ab === undefined) continue
			if (!HARD_CC_ABILITIES.has(ab.Name)) continue

			// Проверяем дальность: может ли способность достать нашего героя
			const dist  = unit.Position.Distance2D(hero.Position)
			const range = (ab.CastRange > 0 ? ab.CastRange : 600) + 150
			if (dist > range) continue

			// Запланировать принудительное включение армлета
			this.forceArmletOn = true
			break
		}
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  HELPERS
	// ═══════════════════════════════════════════════════════════════════════
	private FindArmlet(hero: Hero): item_armlet | undefined {
		return hero.Items.find((item): item is item_armlet => item instanceof item_armlet)
	}

	private CanToggle(hero: Hero): boolean {
		return !hero.IsStunned && !hero.IsHexed && !hero.IsMuted
	}

	/** AA ульт и Doom — армлет принципиально не поможет */
	private HasHardBlockDebuff(hero: Hero): boolean {
		return (
			hero.GetBuffByClass(modifier_ice_blast)         !== undefined ||
			hero.GetBuffByClass(modifier_doom_bringer_doom) !== undefined
		)
	}

	/** Герой под любым CC — команды не пройдут */
	private IsUnderCC(hero: Hero): boolean {
		if (hero.IsStunned || hero.IsHexed) return true
		for (const name of CC_MODIFIER_NAMES) {
			if (hero.GetBuffByName(name) !== undefined) return true
		}
		return false
	}

	private FullReset(): void {
		this.pendingOn              = false
		this.pendingOnTime          = 0
		this.prevHP                 = 0
		this.dotRate                = 0
		this.ccLockedUntil          = 0
		this.forceArmletOn          = false
		this.fallbackLastDropTime   = 0
		this.fallbackLastDropAmount = 0
		this.fallbackTickInterval   = 0
		this.fallbackConfidence     = 0
		this.dotTrackers.clear()
		this.trackedProjs.clear()
		this.pendingMelee.clear()
	}

	// ═══════════════════════════════════════════════════════════════════════
	//  HUD — над головой героя
	// ═══════════════════════════════════════════════════════════════════════
	private OnDraw(): void {
		if (!this.showHud.value || !this.stateToggle.value) return

		const hero = LocalPlayer?.Hero
		if (hero === undefined || !hero.IsAlive) return

		const armlet     = this.FindArmlet(hero)
		const gameTime   = GameState.RawGameTime
		const isOnCd     = gameTime < this.retoggleCdTime
		const isBlocked  = armlet !== undefined && this.HasHardBlockDebuff(hero)
		const isCC       = this.IsUnderCC(hero) || gameTime < this.ccLockedUntil
		const isUnsafe   = this.dotProtection.value && this.IsInsideUnsafeWindow(gameTime)
		const sinceAbuse = gameTime - this.lastAbuseTime

		const worldPos = hero.Position.Clone()
		worldPos.z += hero.HealthBarOffset + 48
		const sp = RendererSDK.WorldToScreen(worldPos)
		if (sp === undefined) return

		// ─ Строка 1: статус ─────────────────────────────────────────────
		const line1 =
			armlet === undefined  ? "Armlet: NOT FOUND"                      :
			isBlocked             ? "BLOCKED (AA/Doom)"                       :
			isCC                  ? "CC ACTIVE — LOCKED"                      :
			isUnsafe              ? `UNSAFE (DoT tick imminent!)`              :
			isOnCd                ? `ABUSED: ${this.lastAbuseReason}`          :
			armlet.IsToggled      ? `ON  HP:${Math.floor(hero.HP)}`            :
			                        `OFF HP:${Math.floor(hero.HP)}`

		// ─ Строка 2: DoT статус ─────────────────────────────────────────
		let line2 = ""
		let minNext = Infinity
		for (const [name, t] of this.dotTrackers) {
			if (t.confidence < 1) continue
			const tn = (t.lastTickTime + t.tickInterval) - gameTime
			if (tn >= 0 && tn < minNext) {
				minNext = tn
				const sn = name.replace("modifier_", "").slice(0, 20)
				line2 = `${sn} ~${Math.floor(t.lastTickDamage)} | next:${tn.toFixed(2)}s [x${t.confidence}]`
			}
		}
		if (line2 === "" && this.fallbackConfidence >= 1 && this.fallbackLastDropTime > 0) {
			const tn = (this.fallbackLastDropTime + this.fallbackTickInterval) - gameTime
			if (tn >= 0) line2 = `DoT(FB) ~${Math.floor(this.fallbackLastDropAmount)} | next:${tn.toFixed(2)}s`
		}
		if (line2 === "" && this.dotRate > 1) {
			line2 = `EMA ~${Math.floor(this.dotRate)} hp/s`
		}
		if (line2 === "" && sinceAbuse < 3) {
			line2 = `Last abuse: ${sinceAbuse.toFixed(1)}s ago`
		}

		// ─ Строка 3: параметры ──────────────────────────────────────────
		const pingMs    = Math.round(this.pingSec * 1000)
		const unsafeMs  = Math.round(this.unsafeWindowSec * 1000)
		const line3     = `Ping:${pingMs}ms | UnsafeWin:${unsafeMs}ms | ON+${this.onDelayMs.value}ms`

		// ─ Цвета ────────────────────────────────────────────────────────
		const c1 =
			isCC      ? new Color(200, 80,  255) :
			isBlocked ? new Color(220, 60,  60)  :
			isUnsafe  ? new Color(255, 60,  60)  :
			isOnCd    ? new Color(255, 215, 0)   :
			            new Color(180, 255, 180)

		const lineH = GUIInfo.ScaleHeight(16)
		const boxW  = GUIInfo.ScaleWidth(240)

		const draw = (text: string, y: number, color: Color, scale: number) => {
			const x = sp.x - boxW / 2
			const r  = new Rectangle()
			r.pos1.CopyFrom(new Vector2(x,     y))
			r.pos2.CopyFrom(new Vector2(x + boxW, y + lineH))
			const rs = new Rectangle()
			rs.pos1.CopyFrom(new Vector2(x + 1,         y + 1))
			rs.pos2.CopyFrom(new Vector2(x + boxW + 1,  y + lineH + 1))
			RendererSDK.TextByFlags(text, rs, new Color(0, 0, 0, 175), scale, TextFlags.Center)
			RendererSDK.TextByFlags(text, r,  color,                   scale, TextFlags.Center)
		}

		draw(line1, sp.y,              c1,                         0.82)
		if (line2 !== "") draw(line2, sp.y + lineH,     new Color(255, 160, 60), 0.74)
		draw(line3, sp.y + lineH * 2,  new Color(120, 170, 220),   0.70)
	}

	// ═══════════════════════════════════════════════════════════════════════
	private OnGameEnded(): void {
		this.retoggleCdTime  = 0
		this.lastAbuseTime   = 0
		this.lastAbuseReason = ""
		this.FullReset()
	}
})()
