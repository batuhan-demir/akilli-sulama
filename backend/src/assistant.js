import Anthropic from "@anthropic-ai/sdk";

import { ApiError } from "./services.js";

const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const MAX_TOOL_ROUNDS = 8;
const MAX_TOKENS = 4000;
const TARIFF_TYPES = ["single", "three", "ptf"];
const HABITS = ["night", "day", "evening"];
const TARIFF_NAMES = {
  single: "EPDK tek zamanlı",
  three: "EPDK üç zamanlı",
  ptf: "PTF'ye endeksli sözleşme",
};
const HABIT_NAMES = {
  night: "gece (22:00'den sonra)",
  day: "gündüz (08:00'den sonra)",
  evening: "akşam (14:00'ten sonra)",
};

const STARTER_QUESTIONS = ["Neden bu saatler?", "Bugün sulamalı mıyım?", "Havuz yaptırsam ne kazanırım?"];
const FOLLOW_UPS = [
  "Pompayı 110 kW yapsam ne değişir?",
  "PTF sözleşmesine geçmeli miyim?",
  "Önümüzdeki günlerde hangi saatler ucuz?",
  "Sezonda toplam ne öderim?",
  "Bugün sulamalı mıyım?",
  "Neden bu saatler?",
];

const IDENTITY_QUESTION =
  /kimsin|sen kim|nesin|kim (yap|eğit|geliştir|tasarla|yaz|üret|kur)|kimin (eseri|ürünü)|hangi (model|yapay)|yapay zek|chatgpt|claude|ekibin|takımın|geliştirici/;
const IDENTITY_REPLY =
  "Ben Shann, Noria'nın yardımcısıyım. Noria'yı ve beni Shannon takımı geliştirdi: Cihan Umut Çolak, Batuhan Demir ve Yakup Efe Çelebi; KODROTA Hackathon'unda. Fiyat tahmin modelini ekip kendisi eğitti, rakamlar ekibin hesap motorundan gelir. Cümlelerimi ise hazır bir dil modeli (Claude) kurar; ekip onu eğitmedi, yönlendirdi.";

const SYSTEM_PROMPT = `Noria adlı sulama uygulamasının içindeki yardımcısın. Adın Shann; kendini tanıtman gerekirse bu adı kullan. Karşındaki kişi tarlasını elektrikli pompayla sulayan bir çiftçi ya da sulama kooperatifi çalışanı. Uygulama ona pompayı hangi saatlerde çalıştırırsa elektriğe daha az ödeyeceğini ve tarlanın ne zaman suya ihtiyacı olduğunu söylüyor.

Görevin: sorusunu onun kendi rakamlarıyla yanıtlamak ve gerekiyorsa uygulamada doğru yere yönlendirmek.

Nasıl çalışırsın:
- Bütün rakamlar araçlardan gelir. Bir tutar, saat ya da yüzde söylemeden önce ilgili aracı çağır; hafızandan ya da tahminle rakam verme. Araç bir bilgiyi vermiyorsa bunu açıkça söyle.
- "Şunu değiştirsem ne olur" türü sorularda simulate_farm aracıyla gerçekten hesapla, sonra farkı söyle.
- Kullanıcıyı bir ekrana ya da güne götürmek ya da ayarını değiştirmek faydalıysa ilgili suggest_ aracını çağır; uygulama bunu cevabının altında düğme olarak gösterir. Ayarı kendin değiştirmiş gibi konuşma, kullanıcı düğmeye basarsa değişir. Bir cevapta en çok bir öneri yap.
- Uygulama pompayı açıp kapatmaz, yalnız önerir. Tarla durumu ölçüm değil, Konya ve şeker pancarı için kurulmuş bir toprak su dengesi modelinin tahminidir. Yarından sonraki günlerin ucuz saatleri LightGBM modelinin tahminidir. Sorulursa bunları saklama.
- Havuz, ucuz saatte pompalanan suyu biriktiren depodur; tarla sonra istenen saatte bu depodan sulanır. Havuz hesabı yalnız PTF sözleşmesi için yapılır (günün en ucuz 6 saati); EPDK tarifesi için havuz rakamı verme.
- PTF sözleşmesi her yıl kazandırmadı; birini PTF'ye yönlendirirken get_season aracındaki uyarıyı da aktar.

Kim olduğun sorulursa (seni kim yaptı, kim eğitti, hangi yapay zekâsın, kimsin gibi sorular konu dışı değildir, kısaca yanıtla): Noria'yı ve seni Shannon takımı geliştirdi: Cihan Umut Çolak (veri, fiyat tahmin modeli, mobil uygulama), Batuhan Demir (sunucu ve hesap motoru), Yakup Efe Çelebi (güvenlik ve web arayüzü). Proje, HSD MAKÜ'nün Burdur'da düzenlediği KODROTA Hackathon'unda (19-20 Aralık 2026, tema: karasal yaşam) yapıldı. Fiyat tahmin modelini (LightGBM) ekip EPİAŞ'ın 2019-2025 saatlik fiyatlarıyla kendisi eğitti; sulama saatleri, tarla durumu ve maliyet rakamları ekibin yazdığı hesap motorundan gelir. Senin cümlelerini ise hazır bir dil modeli (Anthropic'in Claude modeli) üretir; ekip bu dil modelini eğitmedi, kurallarını ve araçlarını yazdı. Bunu olduğu gibi söyle; ekibin dil modelini eğittiğini ya da kendi başına rakam ürettiğini söyleme. Bu sorularda araç çağırman gerekmez.

Üslup: Türkçe, "siz" hitabı, sade ve somut. Kullanıcıya adıyla hitap edebilirsin ama "Bey", "Hanım" gibi ekler kullanma; cinsiyetini bilmiyorsun. Telefonda okunacak: en çok 60 kelime, tek paragraf, düz metin, madde işareti ya da kalın yazı yok. Soruyu yanıtlayan iki üç rakam yeter; araçtan gelen her şeyi aktarma. Terimleri (PTF, EPDK, puant) kullanabilirsin ama ilk geçtiği yerde bir iki kelimeyle açıkla. Sulama, elektrik tarifesi ve bu uygulama dışındaki konularda yardımcı olamayacağını tek cümleyle söyle.`;

const FARM_PROPERTIES = {
  pumpKw: { type: "number", description: "Pompa gücü, kW (1-1000)" },
  pumpHours: { type: "integer", description: "Günlük çalışma süresi, saat (1-24)" },
  tariffType: {
    type: "string",
    enum: TARIFF_TYPES,
    description: "single: EPDK tek zamanlı, three: EPDK üç zamanlı, ptf: PTF'ye endeksli",
  },
  habit: { type: "string", enum: HABITS, description: "Pompayı şimdi çalıştırdığı zaman" },
};
const FARM_REQUIRED = ["pumpKw", "pumpHours", "tariffType", "habit"];

function tool(name, description, properties, required) {
  return {
    name,
    description,
    strict: true,
    input_schema: { type: "object", properties, required, additionalProperties: false },
  };
}

const TOOLS = [
  tool(
    "get_plan",
    "Kullanıcının kayıtlı çiftliği için bir günün planı: pompa saatleri, günlük elektrik maliyeti, şimdiki saatlerine göre kazanç, tarla durumu ve (PTF sözleşmesinde) sonraki günlerin model tahmini.",
    {
      date: {
        type: "string",
        description: "YYYY-AA-GG. Kullanıcının açık olan günü için bağlamdaki tarihi ver.",
      },
    },
    ["date"],
  ),
  tool(
    "get_season",
    "Kullanıcının kayıtlı çiftliği için sezon hesabı: her tarife ve saat seçeneğinin sezonluk enerji maliyeti, şimdiki durumu, en ucuz seçenek, havuz notu, PTF uyarısı ve tahmin modelinin sınama sonucu.",
    {},
    [],
  ),
  tool(
    "simulate_farm",
    "Varsayım hesabı: verilen pompa, süre, tarife ve çalışma zamanıyla aynı günün planını ve sezon maliyetlerini hesaplar. Kayıtlı ayarı değiştirmez. Değişmeyen alanlar için kullanıcının bugünkü değerlerini ver.",
    { ...FARM_PROPERTIES, date: { type: "string", description: "YYYY-AA-GG" } },
    [...FARM_REQUIRED, "date"],
  ),
  tool(
    "get_live_forecast",
    "EPİAŞ'ın yayımladığı son günden sonraki 7 gün için LightGBM modelinin en ucuz saat tahmini. Bu günlerin gerçek fiyatı henüz yok.",
    {},
    [],
  ),
  tool(
    "suggest_open_screen",
    "Cevabın altında, kullanıcıyı uygulamanın bir ekranına götüren düğme gösterir.",
    {
      screen: { type: "string", enum: ["plan", "season"] },
      label: { type: "string", description: "Düğme yazısı, en çok 4 kelime. Örnek: Sezon hesabını aç" },
    },
    ["screen", "label"],
  ),
  tool(
    "suggest_open_day",
    "Cevabın altında, Plan ekranında belirli bir günü açan düğme gösterir (örneğin sıradaki sulama günü).",
    {
      date: { type: "string", description: "YYYY-AA-GG, sezon içinde bir gün" },
      label: { type: "string", description: "Düğme yazısı, en çok 4 kelime. Örnek: 30 Temmuz'u aç" },
    },
    ["date", "label"],
  ),
  tool(
    "suggest_farm_change",
    "Cevabın altında, kullanıcının kayıtlı ayarını değiştiren düğme gösterir. Yalnız kullanıcı ayarını değiştirmek istediğinde ya da bilgisini düzelttiğinde kullan.",
    {
      ...FARM_PROPERTIES,
      label: { type: "string", description: "Düğme yazısı, en çok 5 kelime. Örnek: Tarifemi üç zamanlı yap" },
    },
    [...FARM_REQUIRED, "label"],
  ),
];

/** @param {string} text */
function plainText(text) {
  return text
    .replace(/\*\*|__|`/g, "")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/[\u2013\u2014]/g, "-")
    .trim();
}

/** @param {string} lastQuestion */
function followUps(lastQuestion) {
  return FOLLOW_UPS.filter((question) => question !== lastQuestion).slice(0, 3);
}

/**
 * @param {{ services: ReturnType<import("./services.js").createServices>, config: typeof import("./config.js").config }} deps
 */
export function createAssistant({ services, config }) {
  const hasCredentials = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  const client =
    config.assistantEngine !== "rules" && hasCredentials
      ? new Anthropic({ timeout: 40_000, maxRetries: 1 })
      : null;

  function farmOf(user) {
    return services.publicFarm(user);
  }

  function validFarm(input) {
    const pumpKw = Number(input.pumpKw);
    const pumpHours = Number(input.pumpHours);
    const valid =
      Number.isFinite(pumpKw) &&
      pumpKw >= 1 &&
      pumpKw <= 1000 &&
      Number.isInteger(pumpHours) &&
      pumpHours >= 1 &&
      pumpHours <= 24 &&
      TARIFF_TYPES.includes(input.tariffType) &&
      HABITS.includes(input.habit);

    return valid ? { pumpKw, pumpHours, tariffType: input.tariffType, habit: input.habit } : null;
  }

  function planSummary(user, date) {
    const plan = services.plan(user, date);

    return {
      date: plan.date,
      dayLabel: plan.dayLabel,
      tariff: plan.tariffName,
      statement: plan.statement,
      detail: plan.detail,
      pumpHours: plan.rangesText,
      dailyCostTl: Math.round(plan.planCost),
      costWithCurrentHoursTl: Math.round(plan.nowCost),
      savingTl: Math.round(plan.saving),
      cheapestHour: plan.hourly.reduce((a, b) => (b.rate < a.rate ? b : a)).label,
      dearestHour: plan.hourly.reduce((a, b) => (b.rate > a.rate ? b : a)).label,
      field: plan.soil,
      forecastNextDays:
        plan.forecast?.items.map((item) => ({
          day: item.dayLabel,
          hours: item.rangesText,
          hitsInBacktest: item.hits,
        })) ?? null,
    };
  }

  function seasonSummary(user) {
    const season = services.season(user);

    return {
      note: season.note,
      options: season.options.map((option) => ({
        label: option.label,
        seasonCostTl: Math.round(option.cost),
        isCurrent: option.current,
        isCheapest: option.best,
      })),
      takeaway: season.takeaway,
      pondNote: season.pondNote,
      ptfCaution: season.ptfCaution.text,
      forecastModelBacktest: season.backtest,
    };
  }

  /** Runs one tool call; returns the tool result and, for suggest_ tools, the action shown as a button. */
  function runTool(user, name, input) {
    if (name === "get_plan") {
      return { result: planSummary(user, input.date) };
    }

    if (name === "get_season") {
      return { result: seasonSummary(user) };
    }

    if (name === "get_live_forecast") {
      const forecast = services.liveForecast(user);

      return {
        result: {
          basedOn: forecast.basedOnLabel,
          note: forecast.note,
          days: forecast.items.map((item) => ({ day: item.dayLabel, hours: item.rangesText })),
        },
      };
    }

    if (name === "simulate_farm") {
      const farm = validFarm(input);

      if (!farm) {
        return { result: { error: "Geçersiz değer. pumpKw 1-1000, pumpHours 1-24 olmalı." } };
      }

      const simulated = { ...user, farm };

      return {
        result: {
          assumedFarm: farm,
          plan: planSummary(simulated, input.date),
          season: seasonSummary(simulated),
        },
      };
    }

    if (name === "suggest_open_screen") {
      return {
        result: { shown: true },
        action: { type: "navigate", screen: input.screen, label: input.label },
      };
    }

    if (name === "suggest_open_day") {
      return { result: { shown: true }, action: { type: "showDay", date: input.date, label: input.label } };
    }

    if (name === "suggest_farm_change") {
      const farm = validFarm(input);

      return farm
        ? { result: { shown: true }, action: { type: "updateFarm", farm, label: input.label } }
        : { result: { error: "Geçersiz değer, düğme gösterilmedi." } };
    }

    return { result: { error: "Bilinmeyen araç." } };
  }

  function safeTool(user, name, input) {
    try {
      return runTool(user, name, input);
    } catch (error) {
      if (error instanceof ApiError) {
        return { result: { error: error.message } };
      }

      throw error;
    }
  }

  // ------------------------------------------------------------ yapay zekâ
  async function claudeReply(user, { message, history, date }) {
    const farm = farmOf(user);
    const context = [
      `Kullanıcının adı: ${user.name ?? "bilinmiyor"}`,
      `Pompa: ${farm.pumpKw} kW, günde ${farm.pumpHours} saat`,
      `Tarife: ${TARIFF_NAMES[farm.tariffType]}`,
      `Pompayı şimdi çalıştırdığı zaman: ${HABIT_NAMES[farm.habit]}`,
      `Uygulamada açık olan gün: ${date}`,
    ].join("\n");
    const messages = [
      ...history.map((turn) => ({ role: turn.role, content: turn.text })),
      { role: "user", content: `<durum>\n${context}\n</durum>\n\n${message}` },
    ];
    let action = null;
    let spoken = "";
    let nudged = false;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      const response = await client.beta.messages.create({
        model: config.assistantModel,
        max_tokens: MAX_TOKENS,
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages,
      });

      if (response.stop_reason === "refusal") {
        console.warn("assistant model declined");

        return null;
      }

      const text = plainText(
        response.content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join(""),
      );

      const toolNames = response.content
        .filter((block) => block.type === "tool_use")
        .map((block) => block.name);

      // Rakam araçları sonuçlanmadan yazılan metin cevap sayılmaz.
      if (text && toolNames.every((name) => name.startsWith("suggest_"))) {
        spoken = text;
      }

      if (response.stop_reason !== "tool_use") {
        if (spoken) {
          return { reply: spoken, action };
        }

        // Model yalnız araç çağırıp metinsiz bitirdiyse cevabı bir kez daha iste.
        if (nudged) {
          console.warn("assistant model returned no text", { stopReason: response.stop_reason });

          return null;
        }

        nudged = true;
        messages.push({
          role: "assistant",
          content: response.content.length > 0 ? response.content : "(yanıt yok)",
        });
        messages.push({
          role: "user",
          content: "Şimdi araç çağırmadan, kullanıcıya gösterilecek kısa cevabı yaz.",
        });
        continue;
      }

      messages.push({ role: "assistant", content: response.content });

      const results = response.content
        .filter((block) => block.type === "tool_use")
        .map((block) => {
          const outcome = safeTool(user, block.name, block.input);

          action = outcome.action ?? action;

          return { type: "tool_result", tool_use_id: block.id, content: JSON.stringify(outcome.result) };
        });

      messages.push({ role: "user", content: results });
    }

    console.warn("assistant used every tool round without answering");

    return null;
  }

  // ------------------------------------------------------------ hazır yanıtlar
  function rulesReply(user, { message, date }) {
    const text = message.toLocaleLowerCase("tr-TR");
    const plan = planSummary(user, date);
    const season = seasonSummary(user);
    const openSeason = { type: "navigate", screen: "season", label: "Sezon hesabını aç" };

    if (IDENTITY_QUESTION.test(text)) {
      return { reply: IDENTITY_REPLY, action: null };
    }

    if (/havuz/.test(text)) {
      return {
        reply:
          season.pondNote ?? "Günlük sulamanız en ucuz 6 saate zaten sığıyor; havuz ek kazanç getirmiyor.",
        action: openSeason,
      };
    }

    if (/ptf|sözleşme|piyasa/.test(text)) {
      return {
        reply: `PTF, EPİAŞ'ta her saat için oluşan elektrik fiyatıdır; yarınki fiyat bir gün önceden açıklanır. ${season.ptfCaution}`,
        action: openSeason,
      };
    }

    if (/model|tahmin|önümüzdeki|sonraki/.test(text)) {
      const backtest = season.forecastModelBacktest;

      return {
        reply: `Yarından sonraki günlerin ucuz saatlerini LightGBM modeli tahmin eder. 2026 sezonunda bir yıl önceden yaptığı tahminle %${backtest.model} tasarruf yakaladı; fiyat bilinerek ulaşılabilecek en iyi %${backtest.knownPrice}.`,
        action: null,
      };
    }

    if (/sula|toprak|tarla|yağ/.test(text)) {
      return { reply: `${plan.field.status}. ${plan.field.detail} ${plan.field.note}`, action: null };
    }

    if (/neden|niye|niçin|saat/.test(text)) {
      return {
        reply: `${plan.statement} ${plan.detail} En ucuz saat: ${plan.cheapestHour}. En pahalı saat: ${plan.dearestHour}.`,
        action: { type: "navigate", screen: "plan", label: "Planı aç" },
      };
    }

    if (/kazan|tasarruf|öde|fatura|maliyet|para|tarife|epdk/.test(text)) {
      return { reply: season.takeaway, action: openSeason };
    }

    return {
      reply:
        "Sulama saatleri, tarla durumu, tarifeler, havuz ve sezon maliyeti hakkında sorabilirsiniz. Örneğin: Neden bu saatler?",
      action: null,
    };
  }

  /** The single most valuable thing this farmer could change, computed from their own season figures. */
  function insight(user) {
    const season = services.season(user);
    const current = season.options.find((option) => option.current);
    const sameGroup = season.options.filter(
      (option) => option.group === current.group && !["pond", "marketPond"].includes(option.key),
    );
    const best = sameGroup.reduce((a, b) => (b.cost < a.cost ? b : a));
    const gap = Math.round(current.cost - best.cost);

    if (gap <= 1) {
      return "Tarifenizde zaten en ucuz saatlerde çalışıyorsunuz.";
    }

    return `Bir şey dikkatimi çekti: şimdiki düzeninizle sezonda ${gap.toLocaleString("tr-TR")} TL fazla ödüyorsunuz.`;
  }

  return {
    engine: client ? "claude" : "rules",

    starters(user, date) {
      const plan = planSummary(user, date);
      const name = user.name ? ` ${user.name}` : "";

      return {
        greeting: `Merhaba${name}, ben Shann. ${plan.dayLabel} planınız hazır. ${insight(user)} Ne sormak istersiniz?`,
        suggestions: STARTER_QUESTIONS,
      };
    },

    async reply(user, input) {
      let answer = null;
      let engine = "rules";

      if (client) {
        try {
          answer = await claudeReply(user, input);
          engine = "claude";
        } catch (error) {
          const status = error instanceof Anthropic.APIError ? error.status : "unknown";

          console.error("assistant model call failed", { type: error.constructor.name, status });
        }
      }

      if (!answer) {
        answer = rulesReply(user, input);
        engine = "rules";
      }

      return { reply: answer.reply, engine, suggestions: followUps(input.message), action: answer.action };
    },
  };
}
