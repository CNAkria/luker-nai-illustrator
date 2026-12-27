// Auto-extracted zero-Anlas built-in NAI V4.5 / V5 style preset catalog.
// Contains zero API keys, zero personal URLs, and zero paid reference assets.

export const STYLE_CATEGORIES = [
  {
    "id": "all",
    "label": "全部"
  },
  {
    "id": "erotic",
    "label": "Takaki 色气特化"
  },
  {
    "id": "illust",
    "label": "类脑清透立绘"
  },
  {
    "id": "cinema",
    "label": "正剧电影谱系"
  },
  {
    "id": "custom",
    "label": "自建 / 原图提取"
  }
];

export const BUNDLED_PREVIEW_STYLE_IDS = new Set([
  "takaki-v5-porcelain",
  "takaki-v45-gloss",
  "takaki-v5-plump2d",
  "takaki-v5-painterly",
  "takaki-v45-oily3d",
  "takaki-v45-hirune",
  "iflove-v5-ask-freng",
  "iflove-v5-rella-reagan",
  "iflove-v5-gogalking",
  "iflove-v5-krenz",
  "giver-v45-25d",
  "sf-z04-ciloranko",
  "sf-z03-yoneyama",
  "sf-z12-guweiz",
  "sf-z18-vn-noir",
  "sf-z17-retro-ova",
  "st01-lucifer4-v45-skin2d",
  "st02-sxd-pghk-v45-lush",
  "st03-giver-cool2d-v45",
  "st04-guangguai-soft3d-v45",
  "st05-lucifer1-cheruru-v45",
  "st06-xiaoer4-100layer-v5",
  "st07-oxygen-chenshufen-v5",
  "st08-yz-semiimpasto-v5",
  "st10-takaki-oily3d-v45",
  "st11-takaki-hirune-v45",
  "st12-giver-25d-v45",
  "st13-xiaoer3-mature-v5",
  "st14-aurora-ancient-v5",
  "st15-chiba-krjp-v5",
  "st16-ptn-noir-mature-v5",
  "st17-suozhang-mignon-v45",
  "st18-mengshen-ciloranko-v45",
  "st19-qtc-azurlane-glam-v45",
  "st20-qtc-1999-artnouveau-v45",
  "st21-qtc-aoiogata-street-v45",
  "st22-qtc-dino-liduke-pbr-v45",
  "st23-n5pack-suzumi-bokeh-v5",
  "st24-suozhang-hyulla-v5",
  "st25-aitag-binggong-noir-v5",
  "st26-iflove-krenz-entei-v5",
  "st27-chalklight-editorial-v45",
  "st28-chalklight-veil-v5",
  "st30-yoshida-parchment-v45",
  "st31-kawajiri-90sova-v45",
  "st32-trigger-sushio-kinetic-v45",
  "st33-elden-darkoil-nixeu-v5",
  "st34-terasu-latex-mirror-v45",
  "st35-sigea-s3-boost-v45",
  "st36-sigea-s3-boost-v5",
  "st37-sigea-s1-dusk-v45",
  "st38-sigea-quinn-cyan-v5",
  "st39-sigea-uday-clean-v45",
  "st40-sigea-stormpeak-epic-v45"
]);

export const BUILTIN_STYLES = [
  {
    "id": "takaki-v5-porcelain",
    "name": "Takaki · V5 瓷白微汗半写实",
    "category": "erotic",
    "badge": "盲测主力 V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "256 图盲测主力 V5 配方：微距毛孔与汗珠光泽极强，双人复杂交叠与镜面空间零串色。",
    "prefixPrompt": "fur dataset, year_2025, year_2026, 8k, detailed, high_detail, huge_complexity, masterwork, masterpiece, best_quality, very_aesthetic, newest, highres, 1.5::delicate_facial_features, beautiful_face::, depth_of_field, 1.1::realistic_skin_texture::, 1.2::pores::, -0.5::flat_color, crudely_drawn_image::, 1.4::high_contrast::, soft_lighting, perfect_anatomy, 1.5::blender_(medium)::, 2::semi-realistic::, -2::cel_shading::, -5::3d_face, realistic_face::, -5::artist collaboration::, year 2025, best quality, absurdres, very detailed illustration, 0.52::artist:xipa::, 1.1::artist:sos_adult::, 0.72::artist:ie_(raarami)::, 0.7::artist:almondman, artist:himesaki_rinami::, 2::artist:senzyu::, 0.46::artist:hirune_(imomonono), artist:saintshiro::, 0.28::artist:manzal_sugar::, -0.8::flat_color::, 0.37::3d, blender_(medium)::, 1.27::realistic, photorealistic::, 0.8::glossy skin::, 1.1::photorealistic::, -2::wrong toes, multiple views::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, @_@, mismatched pupils, glowing eyes, bad anatomy, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, lowres, worst quality, low quality, bad quality, normal quality, jpeg artifacts, compression artifacts, blurry, out of focus, motion blur, depth of field, scan artifacts, unfinished, incomplete, upscaled, interpolated, text, logo, watermark, signature, username, bad anatomy, distorted anatomy, anatomical errors, bad proportions, bad limb, bad legs, bad feet, bad hands, mutated hands, extra fingers, missing fingers, fused fingers, extra limbs, missing limbs, amputee, mutation, deformed, disfigured, fused body, deformed face, asymmetrical face, deformed eyes, bad eyes, blank eyes, cloudy eyes, cross-eyed, lazy eye, uneven eyes, low detail eyes, unnatural pupils, unnatural hair, messy hair, oily skin, messy lines, sketch lines, rough lines, style mix, xinzoruo, milkpanda, artist collaboration, mixed styles, inconsistent style, conflicting styles, cropped, bad composition, distorted composition, bad perspective, multiple views, split screen, animation error, chromatic aberration, film grain, vertical banding, moire pattern, halftone, dithering, screentones, monochrome, greyscale, variant set, large variant set, character sheet, turnaround, reference sheet, comic, toon, oekaki, chibi, dated, 1990s (style), big anal, neck abnormality, long neck\", text, speech bubble, dialogue, watermark, signature, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, inset, border::",
    "params": {
      "steps": 28,
      "scale": 7.4,
      "cfgRescale": 0.76,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v45-gloss",
    "name": "Takaki · V4.5 浓墨光泽同人",
    "category": "erotic",
    "badge": "盲测主力 V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "256 图盲测主力 V4.5 配方（Oda non + Bunchi + Dino）：线条锐利、浓墨高反差日系成人同人志质感，0% 周常电量无限刷。",
    "prefixPrompt": "{{{artist:Oda non, artist:hiro_neisan, artist:hirune_(imomonono)}}}, 1.5::artist:bunchi::, 1.2::artist:hero_neisan::, 1.6::dino_(dinoartforame), fuzichoco::, 1.2::artist:sos_adult::, 0.5::artist:ndgd::, 1.2::artist:shiroi_yoru::, 1.2::artist:betabeet::, 0.7::artist:takeda_hiromatsu::, 1.5::artist:ie_(raarami)::, 1.1::artist:channel_(caststation)::, 1.2::artist:akagura::, 0.95::saintshiro::, 0.8::artist:mochirong::, 2.5::year 2025, illustration, official art, masterpiece, best quality, absurdres, very detailed illustration::",
    "suffixPrompt": "no text",
    "negativePrompt": "dairi, kanon (kurogane knights), rui (sugar3), 0.5::kou hiyoyo::, , -0.5::ningen mame::,, anatomical nonsense, bad anatomy, bad proportions, bad hands, bad feet, extra digits, missing finger, wrong hand, wrong feet，no toes, missing limbs, fused body parts, mismatched pupils, glowing eyes, deformed, bad perspective, sketch, lineart, 0.4::flat color::, bold lines, 2::multiple views, upscaled, watermark, copyright notice::, 1.5::simple background::, 1.3::floating particles::, chibi, speech bubble, text, ai-generated, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, ugly, 4koma, chromatic aberration, dithering, halftone, screentone, logo, too many watermarks, negative space, blank page, blurry, glitch, signature, colorful, high contrast, overexposure, -1.2::simple face::, bad illustration, bad portrait, amateur, unfinished, fewer details, vertical lines, vertical banding, disorganized colors, mutation, distorted, disfigured, asymmetrical face, bad eyes, cloudy eyes, blank eyes, unnatural hair, pointy ears, bad limb, bad hand structure, extra hands, fewer digits, bad legs, extra legs, amputee, multiple girls, 3girls, 4girls, 5girls, 6+girls, extra characters, other people, background people, dated, old, doll, anthro, furry, toys, vibrant colors, shadows with figures, blush, distorted composition, turnaround, variant set, large variant set, reference, 2koma, text-only page, username, bad anatomy, bad proportions, deformed, lowres, blurry, worst quality, ugly, extra digits, watermark, text, bad hands, bad perspective, chibi, ai-generated, very displeasing, signature, negative space, bad illustration, mutation, distorted, bad eyes, extra hands, multiple girls, extra characters, dated, old, furry, blush, distorted composition, text, speech bubble, dialogue, watermark, signature, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, inset, border::",
    "params": {
      "steps": 28,
      "scale": 7.4,
      "cfgRescale": 0.76,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v5-plump2d",
    "name": "Takaki · V5 纯二次元饱满肉感",
    "category": "erotic",
    "badge": "原帖52图新串",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "提取自原帖 098 号主力串（Ushikani + Kosubi + Shinjiro + Ukai Saki）：纯正日系饱满肉感色气风，弱化 3D 感，已剥除原帖气泡文字。",
    "prefixPrompt": "-5.1::artist collaboration::, year 2025, year 2026, masterpiece, best quality, absurdres, very detailed illustration, 1.4::artist:ushikani kassen::, 1.21::artist:kosubi_(tsuneta328)::, 0.87::artist:hero_neisan::, 0.8::glossy skin::, 1.2::artist:hotate-chan::, 1.2::artist:shinjiro::, 0.6::artist:chamchami::, 0.58::artist:bunchi::, 0.45::artist:Oda_non::, 0.6::artist:sos_adult::, 1.5::artist:ukai saki::, 1.2::artist:mx2j::, -0.8::flat_color::, 0.5::3d, blender_(medium)::, 0.9::realistic::, no_lineart",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 6.5,
      "cfgRescale": 0,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v5-painterly",
    "name": "Takaki · V5 暗夜厚涂笔触色气",
    "category": "erotic",
    "badge": "厚涂去线稿",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-hirune",
    "description": "提取自原帖 087 号串（Oda_non + Hero_neisan + Ie）：强绘画笔触与深色氛围厚涂，无生硬黑线框。",
    "prefixPrompt": "2.2::painterly brush strokes, digital illustration, official art, perfect anatomy::, 1.8::beautiful eyes, rich deep colors::, -5.1::artist collaboration, sharp thin outline::, -2::flat_color, rough sketch, pixelation, lineart::, {{{artist:Oda_non, artist:hirune_(imomonono)}}}, 1.49::artist:hero_neisan::, 0.6::artist:bunchi::, 0.73::artist:ie_(raarami)::, 0.43::artist:betabeet::, 0.82::artist:sos_adult::, 0.3::dino_(dinoartforame), fuzichoco::, 0.2::artist:akagura::, 0.15::artist:ndgd::, 0.13::artist:shiroi_yoru::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5.9,
      "cfgRescale": 0.44,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v45-oily3d",
    "name": "Takaki · V4.5 油亮高光立体肉感",
    "category": "erotic",
    "badge": "V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "takaki-v45-oily3d",
    "description": "提取自原帖 028 号串（Motsuaki + Gsusart + Nixeu + Ruanjia + WLOP）：次表面散射油亮水光肌理，立体体积感强。",
    "prefixPrompt": "fur dataset, 1.8::oily shiny skin, subsurface scattering, smooth shading::, 0.7::no lineart::, 2.2::intricate detailed, best quality, absurdres::, 1.2::year 2025::, -4::artist collaboration::, -3::simple illustration, flat anime coloring::, 1.3::artist:nixeu, artist:ruanjia::, 1.8::artist:motsuaki, artist:gsusart, artist:hika, artist:bunchi, artist:ie_(raarami)::, 1.1::artist:dikko, artist:wlop, artist:cle_masahiro, artist:null_(nyanpyoun), artist:kanzarin, artist:mochirong, artist:quasarcake, artist:yd_(orange_maru), artist:xiujia_yihuizi::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "dairi, kanon (kurogane knights), rui (sugar3), 0.5::kou hiyoyo::, , -0.5::ningen mame::,, anatomical nonsense, bad anatomy, bad proportions, bad hands, bad feet, extra digits, missing finger, wrong hand, wrong feet，no toes, missing limbs, fused body parts, mismatched pupils, glowing eyes, deformed, bad perspective, sketch, lineart, 0.4::flat color::, bold lines, 2::multiple views, upscaled, watermark, copyright notice::, 1.5::simple background::, 1.3::floating particles::, chibi, speech bubble, text, ai-generated, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, ugly, 4koma, chromatic aberration, dithering, halftone, screentone, logo, too many watermarks, negative space, blank page, blurry, glitch, signature, colorful, high contrast, overexposure, -1.2::simple face::, bad illustration, bad portrait, amateur, unfinished, fewer details, vertical lines, vertical banding, disorganized colors, mutation, distorted, disfigured, asymmetrical face, bad eyes, cloudy eyes, blank eyes, unnatural hair, pointy ears, bad limb, bad hand structure, extra hands, fewer digits, bad legs, extra legs, amputee, multiple girls, 3girls, 4girls, 5girls, 6+girls, extra characters, other people, background people, dated, old, doll, anthro, furry, toys, vibrant colors, shadows with figures, blush, distorted composition, turnaround, variant set, large variant set, reference, 2koma, text-only page, username, bad anatomy, bad proportions, deformed, lowres, blurry, worst quality, ugly, extra digits, watermark, text, bad hands, bad perspective, chibi, ai-generated, very displeasing, signature, negative space, bad illustration, mutation, distorted, bad eyes, extra hands, multiple girls, extra characters, dated, old, furry, blush, distorted composition, text, speech bubble, watermark, signature, multiple views, comic, panels",
    "params": {
      "steps": 28,
      "scale": 6.9,
      "cfgRescale": 0.72,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "takaki-v45-hirune",
    "name": "Takaki · V4.5 柔美修长熟女风",
    "category": "erotic",
    "badge": "V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "takaki-v45-hirune",
    "description": "提取自原帖 051 号串（Hirune + Honjou Raita + Chamchami）：九头身修长比例、精致发丝与电影级轮廓光，极契合御姐与母系角色。",
    "prefixPrompt": "{{{{artist:hirune_(imomonono)}}}}, 1.3::artist:honjou_raita, artist:nakamura_regura, artist:chamchami::, 1.5::highly detailed face, beautiful hair strands, refined expressive eyes::, 1.35::rim lighting, deep shadows, volumetric lighting, high contrast, cinematic lighting::, 1.2::dramatic highlights, sharp focus::, 2.2::best quality, absurdres, very aesthetic, detailed, masterpiece, official art::",
    "suffixPrompt": "no text",
    "negativePrompt": "dairi, kanon (kurogane knights), rui (sugar3), 0.5::kou hiyoyo::, , -0.5::ningen mame::,, anatomical nonsense, bad anatomy, bad proportions, bad hands, bad feet, extra digits, missing finger, wrong hand, wrong feet，no toes, missing limbs, fused body parts, mismatched pupils, glowing eyes, deformed, bad perspective, sketch, lineart, 0.4::flat color::, bold lines, 2::multiple views, upscaled, watermark, copyright notice::, 1.5::simple background::, 1.3::floating particles::, chibi, speech bubble, text, ai-generated, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, ugly, 4koma, chromatic aberration, dithering, halftone, screentone, logo, too many watermarks, negative space, blank page, blurry, glitch, signature, colorful, high contrast, overexposure, -1.2::simple face::, bad illustration, bad portrait, amateur, unfinished, fewer details, vertical lines, vertical banding, disorganized colors, mutation, distorted, disfigured, asymmetrical face, bad eyes, cloudy eyes, blank eyes, unnatural hair, pointy ears, bad limb, bad hand structure, extra hands, fewer digits, bad legs, extra legs, amputee, multiple girls, 3girls, 4girls, 5girls, 6+girls, extra characters, other people, background people, dated, old, doll, anthro, furry, toys, vibrant colors, shadows with figures, blush, distorted composition, turnaround, variant set, large variant set, reference, 2koma, text-only page, username, bad anatomy, bad proportions, deformed, lowres, blurry, worst quality, ugly, extra digits, watermark, text, bad hands, bad perspective, chibi, ai-generated, very displeasing, signature, negative space, bad illustration, mutation, distorted, bad eyes, extra hands, multiple girls, extra characters, dated, old, furry, blush, distorted composition, text, speech bubble, watermark, signature, multiple views, comic, panels",
    "params": {
      "steps": 28,
      "scale": 6.8,
      "cfgRescale": 0.68,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-ask-freng",
    "name": "智库精选 · V5 清透丝滑插画 (Ask × Entei)",
    "category": "illust",
    "badge": "清透百搭",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自智库精选 01 号串（Entei Ryu + Ask + Gomzi + Tekito Midori）：色彩干净通透，男女角色骨相均极俊美自然。",
    "prefixPrompt": "1.01::artist:feipin zhanshi::, 1.44::artist:entei_ryu::, 0.87::artist:ask (askzy)::, 1.48::artist:gomzi::, 0.81::artist:quuni::, 1.28::artist:matcha (mattyan)::, 1.91::artist:tekito_midori::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-rella-reagan",
    "name": "智库精选 · V5 戏剧光影立绘 (Rella × Reagan)",
    "category": "illust",
    "badge": "氛围光影",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自智库精选 06 号串（Reagan Long + Barbarian TK + Rella + Sui Yamami）：戏剧性冷暖打光与精致立绘质感。",
    "prefixPrompt": "1.77::artist:reagan_long::, 1.86::artist:barbarian tk::, 1.56::artist:rella::, 1.16::artist:sui_yamami::, 1.24::artist:Zero_Q_0q::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-gogalking",
    "name": "智库精选 · V5 鲜明张力现代风 (Gogalking × Haze)",
    "category": "illust",
    "badge": "现代都市",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "提取自智库精选 03 号串（Gogalking + Haze + Taotao）：线条张力强，极适合现代都市、街头与恶女/辣妹题材。",
    "prefixPrompt": "1.21::artist:gogalking::, 0.8::artist:nyte_tyde::, 1.38::artist:haze_(7h4ze)::, 1.2::artist:feipin zhanshi::, 1.84::artist:taotao::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "iflove-v5-krenz",
    "name": "智库精选 · V5 扎实结构厚涂 (Krenz × Dayama)",
    "category": "illust",
    "badge": "结构厚涂",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自智库精选 05 号串（Krenz + Dayama + Ruoganzhao + Freng）：人体透视结构硬朗扎实，大角度镜头不易崩。",
    "prefixPrompt": "1.47::artist:krenz::, 1.27::artist:dayama::, 1.63::artist:ruoganzhao::, 1.35::artist:barbarian tk::, 0.86::artist:freng::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 5,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "giver-v45-25d",
    "name": "Giver · V4.5 柔雾低饱和 2.5D 写实",
    "category": "illust",
    "badge": "V4.5 · 0耗电",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "提取自 Giver 画风研究串（Ruanjia + Nixeu + Rella + Seven）：高级柔雾低饱和微写实妆容风，0% 周常耗电。",
    "prefixPrompt": "1.2::exquisite makeup, stunning face, official art style::, 3.2::3d, realistic, photorealistic::, 0.65::oda_non::, 1.35::ruanjia::, 1.05::wo_jiushi_kanbudong::, 1.05::artist:seven_(sixplusone)::, 0.8::nixeu::, 0.93::artist:rella::, desaturated, muted colors, soft lighting",
    "suffixPrompt": "location, very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, text, speech bubble, dialogue, watermark, signature, username, artist name, bad anatomy, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, unfinished, split screen, comic panels, 4koma, frame, border",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.85,
      "sampler": "k_dpmpp_2m",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "sf-z04-ciloranko",
    "name": "正剧谱系 · Ciloranko 华丽水润光泽",
    "category": "cinema",
    "badge": "SF-Z04",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "工作台 SF-Z04 零垫图纯画师配方（Ciloranko + Wanke + Modare）：肤质与唇部水润高光饱满，浪漫奇幻正剧首选。",
    "prefixPrompt": "1.1::artist:ciloranko::, 0.8::artist:wanke::, 0.5::artist:modare::, luminous glossy highlights, rich jewel-toned color depth, delicate hair strands, painterly fantasy illustration",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.3,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z03-yoneyama",
    "name": "正剧谱系 · 米山舞流光动态原画",
    "category": "cinema",
    "badge": "SF-Z03",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "工作台 SF-Z03 配方（Yoneyama Mai + Tarou2 + Redjuice）：高速流光粒子、飞散碎发与大透视战斗/高潮定格。",
    "prefixPrompt": "1.15::artist:yoneyama mai::, 0.55::artist:tarou2::, 0.4::artist:redjuice::, kinetic motion blur, chromatic aberration accents, luminous prism light streaks, dynamic foreshortening, stylish modern anime key visual",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.2,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z12-guweiz",
    "name": "正剧谱系 · Guweiz 清冷电影宽银幕",
    "category": "cinema",
    "badge": "SF-Z12",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "giver-v45-25d",
    "description": "工作台 SF-Z12 配方（Guweiz + Kan Liu + Zheng Wei Gu）：冷雨青灰与暖灯倒影交织的叙事电影感。",
    "prefixPrompt": "1.15::artist:guweiz::, 0.5::artist:kan liu (666k)::, 0.35::artist:zheng wei gu::, cinematic framing, cool slate atmosphere and warm light reflections, moody atmospheric mist",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.2,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z18-vn-noir",
    "name": "正剧谱系 · 黑金高反差视觉小说",
    "category": "cinema",
    "badge": "SF-Z18",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "工作台 SF-Z18 配方（Koyorin + Morikura En + Jhony Caballero）：大片纯黑明暗剪影撞击高饱和冷艳高光。",
    "prefixPrompt": "0.85::artist:koyorin::, 0.7::artist:morikura en::, 0.6::artist:jhony caballero::, stark noir chiaroscuro ink shadows, graphic novel cover composition, dramatic silhouette",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.4,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "sf-z17-retro-ova",
    "name": "正剧谱系 · 90年代复古赛璐璐 OVA",
    "category": "cinema",
    "badge": "SF-Z17",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-hirune",
    "description": "工作台 SF-Z17 配方（川尻善昭 + 美树本晴彦 + 漆原智志）：90 年代硬派 OVA 复古赛璐璐高光阴影与胶片光晕。",
    "prefixPrompt": "0.9::artist:kawajiri yoshiaki::, 0.7::artist:mikimoto haruhiko::, 0.6::artist:urushihara satoshi::, 1990s anime ova cel shading, hand-painted gouache background, retro film halation glow, deep shadow contrast",
    "suffixPrompt": "best quality, amazing quality, very aesthetic, masterpiece, absurdres, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, out of focus, blank glowing eyes, no pupils, chibi, speech bubble, text, watermark, signature, username, ui, frame, border, multiple views, character sheet, turnaround, comic panels, split screen",
    "params": {
      "steps": 23,
      "scale": 5.5,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": true
    }
  },
  {
    "id": "st01-lucifer4-v45-skin2d",
    "name": "[ST01] 类脑路西法4号 · 清透肤质二次元",
    "category": "erotic",
    "badge": "类脑精选 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st01-lucifer4-v45-skin2d",
    "description": "[ST01 · 类脑 Discord #💫︱绘图论坛 · 路西法酱《色色图楼与画师串分享》已标注4号串 (tid=1554648674154578010)] 路西法酱最满意的二次元主力串（Toma50 + Xipa + Akita Hika + Sos Adult + Dino）：兼顾清透皮肤弹性压痕与精致二次元五官。",
    "prefixPrompt": "1.8::artist:toma_(toma50), artist:xipa::, 1.4::artist:akita_hika, artist:sos_adult, artist:blue_gk::, artist:ratatatat74, 0.6::artist:almondman, artist:bluefield, artist:pepq::, artist:kobinbin, artist:ie_(raarami), 0.8::artist:dino_(dinoartforame)::, -4::artist collaboration::, year 2024, year 2025, 1.5::masterpiece, best quality, very aesthetic, absurdres::, 1.3::realistic rendering, intricate details, ultra-detailed, perfect anatomy::, 0.4::cool lighting, cinematic lighting, detailed shading::, skindentation",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.35,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st02-sxd-pghk-v45-lush",
    "name": "[ST02] 类脑SxD · 白鸽偏久华彩肉韵",
    "category": "erotic",
    "badge": "全身不崩 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st02-sxd-pghk-v45-lush",
    "description": "[ST02 · 类脑 Discord #💫︱绘图论坛 · Sade《NAI模型画师串用串改串记录 | SxD》(tid=1582332450095374517)] Pigeon666 + Henken + Ohisashiburi + Gogalking + Imamura Ryou：文生图全身像人脸极稳，线条流畅且色彩饱和丰富。",
    "prefixPrompt": "0.8::artist:hito_komoru::, 1.3::artist:henken::, 1.5::artist:pigeon666 ::, artist:ie_(raarami), artist:solipsist, artist:gogalking, artist:imamura_ryou, 1.2::artist:ohisashiburi::, year 2025, year 2024, -3::artist collaboration::, 1.3::8k wallpaper::, 1.1::ultra detailed::, best quality, amazing quality, masterpiece, incredibly absurdres, intricate details, highres, stunning composition, 1.2::ambient occlusion::, ray tracing reflections, 1.0::subsurface scattering::, 1.1::volumetric lighting::, realistic shading, intricate linework, crisp outlines, vibrant colors, balanced contrast",
    "suffixPrompt": "very aesthetic, amazing quality, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.2,
      "cfgRescale": 0.3,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st03-giver-cool2d-v45",
    "name": "[ST03] 类脑Giver · 冷调雾感高精动漫",
    "category": "erotic",
    "badge": "冷调叙事 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st03-giver-cool2d-v45",
    "description": "[ST03 · 类脑 Discord #💫︱绘图论坛 · Giver《放大招 NAI4.5/5 画风研究》冷调动漫串 (tid=1558762346321805372)] Oda non + Misaka12003-gou + Mana + Keihh：清冷雾感与干净平涂高完成度融合，适合清冷孤傲角色。",
    "prefixPrompt": "3::masterpiece, best quality, absurdres, very aesthetic, newest::, highly finished, digital illustration, 0.62::artist:oda_non::, 1.2::artist:misaka12003-gou::, 0.8::artist:mana_(remana)::, 0.75::artist:keihh::, artist:leo-dont-want-to-be-a-painter, -2.5::artist collaboration::, year 2025, 4k, highly intricate illustration, lively color, soft cool-toned lighting, 1.5::ultra-detailed::, 1.4::flat_color::, {high-end aesthetic}",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.5,
      "sampler": "k_dpmpp_2m",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st04-guangguai-soft3d-v45",
    "name": "[ST04] 类脑光怪陆离 · 柔滑奶肌微写实",
    "category": "erotic",
    "badge": "柔雾奶肌 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st04-guangguai-soft3d-v45",
    "description": "[ST04 · 类脑 Discord #💫︱绘图论坛 · 光怪陆离《Nai4.5 分享一下我的母猪串》(tid=1552582590815543296)] BM94199 + Nixeu + Rhasta + WLOP + Kuook + Ucupumar：去油光柔雾奶白肌肤与微 3D 次表面散射体积感。",
    "prefixPrompt": "2.2::realistic, photorealistic, realistic rendering, smooth texture, soft tone, soft color::, 4::masterpiece, best quality, very aesthetic, absurdres, newest, highres, high complexity, perfect anatomy, refined rendering, ultra detailed::, 1.6::realistic skin, body blush, pale skin::, 1.2::subsurface scattering::, 2::artist:bm94199 ::, 1.2::artist:rhasta::, 0.6::artist:jumonji::, 1.2::artist:wlop::, 1.2::artist:blue_gk::, 1.2::artist:yd_(orange_maru)::, 0.6::artist:chamchami::, 0.6::artist:ushikani_kassen::, 1.5::artist:nixeu::, 1.2::artist:kuook::, -3::artist collaboration, deformed, outline, lineart::, year 2025, depth of field",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, 3::oily skin, plastic skin::, 8::3d face, realistic face::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.3,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st05-lucifer1-cheruru-v45",
    "name": "[ST05] 类脑路西法1号 · 切噜噜魔改水光肌",
    "category": "cinema",
    "badge": "水光肌理 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st05-lucifer1-cheruru-v45",
    "description": "[ST05 · 类脑 Discord #💫︱绘图论坛 · 路西法酱已标注1号切噜噜魔改串 (tid=1554648674154578010)] Xipa + Pepq + Sos Adult + Dishwasher1910 + Dino/Wanke/Liduke：兼具方舟系锐利配饰质感与通透次表面散射肌肤。",
    "prefixPrompt": "1.8::artist:xipa::, 1.4::artist:pepq, artist:sos_adult, artist:dishwasher1910 ::, 0.7::artist:ratatatat74 ::, 0.6::artist:bee_(deadflow), artist:akita_hika, artist:almondman, artist:toma_(toma50), artist:bluefield::, artist:kobinbin, artist:ie_(raarami), 0.5::official art::, 0.8::artist:dino_(dinoartforame), artist:wanke, artist:liduke::, skindentation, -4::artist collaboration, flat color::, year 2024, year 2025, 1.5::masterpiece, best quality, very aesthetic, absurdres::, 1.3::detailed skin textures, realistic rendering, intricate details, perfect anatomy::, 1.2::subsurface scattering, super fine illustration, sharp focus::, 0.4::chiaroscuro, cinematic lighting::, clean lines, shiny skin",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.2,
      "cfgRescale": 0.35,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st06-xiaoer4-100layer-v5",
    "name": "[ST06] 类脑小二4号 · 百层手绘电影漫画",
    "category": "cinema",
    "badge": "小二顶级夯 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st01-lucifer4-v45-skin2d",
    "description": "[ST06 · 类脑 Discord #💫︱绘图论坛 · 小二串串研究中心《NAI 5 第四个串 - 手绘漫画风》(tid=1535497664547004477)] 小二研究中心置顶力荐『兼容性&稳定性MAX顶级夯串』（Kurono Mitsuki + Ahonoko + Zhiyan Li + Boninit + Inoitoh + Nixeu）：抑扬顿挫的手绘细线稿与柔润电影级光影。",
    "prefixPrompt": "1.5::semi-realistic anime::, 1.35::cinematic illustration::, year 2025, year 2026, 100-layer, 1.2::artist:kurono_mitsuki::, 1.1::artist:ahonoko::, 0.7::artist:ogipote::, 1.0::artist:inoitoh::, 1.2::artist:zhiyan_li::, 1.05::artist:boninit::, 0.75::artist:kyokucho::, 0.7::artist:xiujia_yihuizi::, 0.58::artist:nixeu::, 1.0::artist:da_mao_banlangen::, 0.9::artist:inoue_kiyoshirou::, 0.7::artist:ogre_(illustogre)::, canvas (medium), 1.4::blender (medium)::, 1.1::clean lineart, sharp lineart, ultra fine lineart, delicate linework, variable line weight::, 1.2::masterpiece, best quality, amazing quality, very aesthetic::, {ultra-detailed, absurdres}, 1.4::detailed skin, realistic skin texture, natural skin texture, smooth skin::, soft skin glow, soft shading, 0.3::glowing, rim lighting::, {{depthness, enhanced visuals, depth of field}}, 1.15::perfect anatomy, perfect proportions::, -1.1::flat color::, -1.5::3D face, realistic face::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 25,
      "scale": 6.5,
      "cfgRescale": 0.1,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st07-oxygen-chenshufen-v5",
    "name": "[ST07] 类脑罐装氧气 · 陈淑芬古典水彩油彩",
    "category": "erotic",
    "badge": "古典言情水彩 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st12-giver-25d-v45",
    "description": "[ST07 · 类脑 Discord #💫︱绘图论坛 · 罐装氧气《NAI5 跑图/画师串存档》DP032/DP038 原图提取 (tid=1567552370978725978)] 台湾言情插画宗师陈淑芬 + 平凡（Der Jen）+ Seapall + Drowsyww + WLOP：极具辨识度的东方唯美半写实水彩油画肌理与丝绒唇色。",
    "prefixPrompt": "masterpiece, best quality, very aesthetic, absurdres, highres, 1.05::artist:chen_shu_fen::, 0.5::artist:drowsyww::, 0.72::artist:seapall::, 0.7::artist:der_jen::, 0.5::artist:solipsist::, 0.35::artist:wlop::, -2::yellow tint, big head, split eyebrows, too glossy lips::, 2000s (style), 2010s (style), soft focus, pale skin, 2.5d, satin lips, soft sheen, velvet lips, delicate painterly brushwork",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 7,
      "cfgRescale": 0,
      "sampler": "k_euler",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st08-yz-semiimpasto-v5",
    "name": "[ST08] 类脑yz × 析柠 · 半厚涂东方仙武闪光",
    "category": "cinema",
    "badge": "半厚涂奇幻 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st03-giver-cool2d-v45",
    "description": "[ST08 · 类脑 Discord #💫︱绘图论坛 · yz《NAI5串/半厚涂》(tid=1577637613332988066)] Xilmo + Xiaobanbei Milk + Yao Liaowang + Solipsist + Liduke + Yoneyama Mai：凌厉半厚涂块面叠微闪光摄影反差，极适合冷兵器与东方奇幻。",
    "prefixPrompt": "0.9::artist:xilmo::, 0.75::artist:xiaobanbei_milk::, 0.7::artist:yao_liaowang::, 1.1::artist:solipsist::, 0.8::artist:misaka12003-gou::, 0.22::artist:dang0_23 ::, 0.6::artist:liduke::, 0.7::artist:yoneyama_mai::, masterpiece, best quality, very aesthetic, highres, -2::artist collaboration::, year 2025, 0.84::cel animation coloring, flash photography::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "3d, lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 7.2,
      "cfgRescale": 0.2,
      "sampler": "k_euler",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st10-takaki-oily3d-v45",
    "name": "[ST10] 类脑Takaki · 次表面散射油亮立体肌",
    "category": "erotic",
    "badge": "无框油润 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st10-takaki-oily3d-v45",
    "description": "[ST10 · 类脑 Discord #💫︱绘图论坛 ·《重振nai母猪串荣光》028号无框立体串 (tid=1524495464311947284)] Nixeu + Ruanjia + Motsuaki + Gsusart + WLOP + Quasarcake：弱化黑线稿，油润水光肌理与厚重CG体块。",
    "prefixPrompt": "fur dataset, 1.8::oily shiny skin, subsurface scattering, smooth shading::, 0.7::no lineart::, 2.2::intricate detailed, best quality, absurdres::, 1.2::year 2025 ::, -4::artist collaboration::, -3::simple illustration, flat anime coloring::, 1.3::artist:nixeu, artist:ruanjia::, 1.8::artist:motsuaki, artist:gsusart, artist:hika, artist:bunchi, artist:ie_(raarami)::, 1.1::artist:dikko, artist:wlop, artist:cle_masahiro, artist:null_(nyanpyoun), artist:kanzarin, artist:mochirong, artist:quasarcake, artist:yd_(orange_maru), artist:xiujia_yihuizi::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.9,
      "cfgRescale": 0.72,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st11-takaki-hirune-v45",
    "name": "[ST11] 类脑Takaki · Hirune九头身高挑御姐",
    "category": "erotic",
    "badge": "修长御姐 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st11-takaki-hirune-v45",
    "description": "[ST11 · 类脑 Discord #💫︱绘图论坛 ·《重振nai母猪串荣光》051号修长轮廓光串 (tid=1524495464311947284)] Hirune + 本庄雷太 + 中村Regura + Chamchami：高挑修长成熟骨相、极致发丝分束与电影戏剧逆光，极契合破晓者高海拔御姐群像。",
    "prefixPrompt": "{{{{artist:hirune_(imomonono)}}}}, 1.3::artist:honjou_raita, artist:nakamura_regura, artist:chamchami::, 1.5::highly detailed face, beautiful hair strands, refined expressive eyes::, 1.35::rim lighting, deep shadows, volumetric lighting, high contrast, cinematic lighting::, 1.2::dramatic highlights, sharp focus::, 2.2::best quality, absurdres, very aesthetic, detailed, masterpiece, official art::",
    "suffixPrompt": "no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.8,
      "cfgRescale": 0.68,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st12-giver-25d-v45",
    "name": "[ST12] 类脑Giver · 柔雾低饱和 2.5D 妆容",
    "category": "illust",
    "badge": "低饱和高级感 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st12-giver-25d-v45",
    "description": "[ST12 · 类脑 Discord #💫︱绘图论坛 · Giver《画风研究》画师串1 (tid=1558762346321805372)] BM94199 + Ruanjia + Nixeu + Rella + Dino/Liduke：高级灰调漫反射妆容与细腻皮肤微纹理。",
    "prefixPrompt": "1.2::exquisite makeup, stunning face, official art style::, 3.2::3d, realistic, photorealistic::, 0.65::artist:oda_non::, 1.75::artist:bm94199 ::, 1.35::artist:ruanjia::, 1.05::artist:wo_jiushi_kanbudong::, 1.05::artist:seven_(sixplusone)::, 0.8::artist:nixeu::, 0.93::artist:rella::, 0.7::artist:dino_(dinoartforame), artist:wanke, artist:liduke::, desaturated, muted colors, soft lighting, ambient occlusion, year 2025",
    "suffixPrompt": "location, very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.85,
      "sampler": "k_dpmpp_2m",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st13-xiaoer3-mature-v5",
    "name": "[ST13] 类脑小二3号 · 水墨细线成熟御姐",
    "category": "cinema",
    "badge": "最稳御姐串 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st11-takaki-hirune-v45",
    "description": "[ST13 · 类脑 Discord #💫︱绘图论坛 · 小二串串研究中心《NAI 5 第三个串 - 成熟御姐串》(tid=1535497664547004477)] Re0n + 村田雄介 + Ushikani Kassen + Nixeu + Oda non + Dishwasher1910：微融水墨气韵的精细线稿与柔光御姐皮肤。",
    "prefixPrompt": "1.35::very aesthetic, masterpiece, amazing quality, absurdres, ultra-detailed, highres::, {year 2026}, ::newest::, enhanced visuals, 1.2::semi-realistic, ink wash style::, 1.1::fine lineart, delicate linework, detailed linework::, 1.05::cinematic illustration, key art::, 1.05::detailed skin, realistic skin texture::, 1.15::subsurface scattering, soft skin glow::, [[shiny skin]], 1.05::soft shading, gentle shading, subtle ambient occlusion::, ::perfect anatomy, perfect proportions::, intricate details, 1.15::artist:re0n::, 0.95::artist:wo_jiushi_kanbudong::, 0.85::artist:ushikani_kassen::, ::artist:murata_yuusuke::, 0.75::artist:xiaobanbei_milk::, 0.65::artist:nixeu::, 0.55::artist:oda_non::, 0.6::artist:taesi::, 0.6::artist:dishwasher1910 ::, 0.8::artist:inoitoh::, 1.1::realistic lighting, depth of field::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 7,
      "cfgRescale": 0.1,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st14-aurora-ancient-v5",
    "name": "[ST14] 类脑煎煎蛋蛋 · 半厚涂古风艳丽串",
    "category": "erotic",
    "badge": "古风艳色 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st05-lucifer1-cheruru-v45",
    "description": "[ST14 · 类脑 Discord #💫︱绘图论坛 · Aurora《煎煎蛋蛋串串》标注『半厚涂古风萌二串』(tid=1579533477005631488)] Eteru + Gloriash + Qian Shushu + Cuso4 + Baichuan：华丽东方丝绸光泽与灵动媚眼，日常古风雅致、色气镜头极艳。",
    "prefixPrompt": "year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, 1.3::artist:eteru::, artist:gloriash, 1.15::artist:qian_shushu::, 0.6::artist:cuso4_suiwabutu::, 0.6::artist:baichuan_baichuan::, 0.4::artist:yinzimiemie::, 0.6::love and deepspace::, 0.65::artist:80isiiii::, 0.3::artist:seapall::, semi-impasto painterly shading, delicate hair strands",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.15,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st15-chiba-krjp-v5",
    "name": "[ST15] 类脑Chiba · 韩系质感×日系清颜文生图",
    "category": "illust",
    "badge": "文生图特化 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st01-lucifer4-v45-skin2d",
    "description": "[ST15 · 类脑 Discord #💫︱绘图论坛 · chiba《NAI5 画师串跑图交流/分享》DP041 原图提取 (tid=1580824645593202698)] 专为纯文生图调校：Freng + Hvvvzzz/Nykim0915/Syagamu 提供韩系立体材质，Yoneyama Mai + Hiten + Shirabii 锚定清透日系五官。",
    "prefixPrompt": "0.9::artist:freng::, 1.5::artist:hvvvzzz, artist:nykim0915, artist:syagamu::, 0.5::artist:wanke::, 0.7::artist:yoneyama_mai::, 0.57::artist:hiten_(hitenkei)::, 0.63::artist:shirabii::, artist:tomari_(veryberry00), year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, luminous lighting, crisp details",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.5,
      "cfgRescale": 0,
      "sampler": "k_euler",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st16-ptn-noir-mature-v5",
    "name": "[ST16] 类脑罐装氧气 · 无期迷途暗调冷艳御姐",
    "category": "cinema",
    "badge": "无期暗调 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st03-giver-cool2d-v45",
    "description": "[ST16 · 类脑 Discord #💫︱绘图论坛 · 罐装氧气《柔情啊·无期迷途熟女串》DT62 (tid=1567552370978725978)] Path to Nowhere + 由贵香织里 (Yuki Kaori) + 岛崎麻里 + Seapall：暗黑哥特冷艳骨相与硬朗西幻半厚涂，和昔兰尼/艾薇尔/奎茵绝配。",
    "prefixPrompt": "year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, highres, 1.2::path_to_nowhere::, 0.4::artist:mgong520 ::, 0.3::artist:nishiii26miii::, 0.5::artist:cui_suika::, 0.8::artist:yuki_kaori::, 0.15::artist:oda_non::, 0.6::artist:shimazaki_mari::, 0.7::artist:seapall::, 2.5d, -2::3d, reality, yellow tint, big head::, dramatic moody chiaroscuro",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.5,
      "cfgRescale": 0.15,
      "sampler": "k_euler",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st17-suozhang-mignon-v45",
    "name": "[ST17] 所长法典4.5 · Mignon柔焦微光暖肌",
    "category": "illust",
    "badge": "所长法典 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st17-suozhang-mignon-v45",
    "description": "[ST17 · NAI Atelier 内置法典 QuickTagCloud ·《所长法典 suozhang.json》编纂者 NAI4.5 常用画师组] Mignon + Quasarcake + Houkisei + Kedama Milk + 40hara + Piromizu + Ke-ta + Modare：极致通透柔焦腹肌/锁骨微光与温柔空气感。",
    "prefixPrompt": "0.65::artist:mignon, artist:quasarcake, artist:houkisei, artist:kedama_milk, artist:40hara::, artist:piromizu, [artist:ke-ta], [artist:modare], year 2024, year 2025, masterpiece, best quality, very aesthetic, absurdres, luminous translucent skin glow, delicate hair strands, soft atmospheric lighting",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.25,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st18-mengshen-ciloranko-v45",
    "name": "[ST18] 梦神图包4.5 · 极彩华丽二游满破立绘",
    "category": "illust",
    "badge": "梦神4.5F · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st18-mengshen-ciloranko-v45",
    "description": "[ST18 · NAI Atelier 内置法典 QuickTagCloud ·《nai45_community_pack.json》梦神个人精选图包核心串] 天凉多喝防冻液 + Ciloranko + Sho_lwlw + Mika Pikazo (低权点缀) + Tsunako：宝石般清澈高光眼眸与华丽飞散高彩立绘。",
    "prefixPrompt": "artist:tianliang_duohe_fangdongye, artist:ciloranko, artist:sho_(sho_lwlw), 0.4::artist:baocaizi, artist:mika_pikazo::, artist:tsunako, year 2025, masterpiece, best quality, very aesthetic, absurdres, official art, vibrant jewel-toned colors, luminous eye catchlights, intricate hair and fabric details",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.25,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st19-qtc-azurlane-glam-v45",
    "name": "[ST19] QTC高赞 · 碧蓝云桑奢华丰润立绘",
    "category": "erotic",
    "badge": "QTC高赞 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st19-qtc-azurlane-glam-v45",
    "description": "[ST19 · NAI Atelier 内置 QuickTagCloud 社区串广场 `/api/community` · magnum 高赞串 (36 likes)] Yunsang (云桑) + Akagi Rio + BM94199 + YD (Orange Maru) + Kekemotsu + Michiking：碧蓝航线L2D级丝袜/礼服/丰满曲线肉感天花板。",
    "prefixPrompt": "1.3::artist:yunsang::, 1.2::artist:akagi_rio::, 0.9::artist:bm94199 ::, 0.9::artist:yd_(orange_maru)::, 0.9::artist:kekemotsu::, 0.9::artist:michiking::, -3::artist collaboration::, year 2025, 2.2::masterpiece, best quality, very aesthetic, absurdres, official art::, 1.3::glossy highlights, supple skin texture, rich fabric sheen, intricate lace and metal details::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.4,
      "cfgRescale": 0.4,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st20-qtc-1999-artnouveau-v45",
    "name": "[ST20] QTC高赞 · 重返未来1999复古新艺术绘卷",
    "category": "cinema",
    "badge": "1999新艺术 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st20-qtc-1999-artnouveau-v45",
    "description": "[ST20 · NAI Atelier 内置 QuickTagCloud 社区串广场 · 温知澄《仿新艺术主义/胶片环绕》(27+18 likes)] Min_120716 + Kaiaik + Rolua + Nueegochi + Yoneyama Mai：英伦神秘学复古油彩、新艺术装饰线条与电影海报构图。",
    "prefixPrompt": "0.6::artist:min_(120716)::, 0.2::artist:kaiaik_(zheliakaina)::, 0.4::artist:rolua::, 0.8::artist:nueegochi::, 0.85::artist:yoneyama_mai::, 0.6::artist:sixii::, year 2025, 2.2::clean lineart, stunning composition, art nouveau aesthetic, painterly vintage illustration::, rich muted jewel palette, dramatic rim lighting, masterpiece, best quality, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.25,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st21-qtc-aoiogata-street-v45",
    "name": "[ST21] QTC高赞 · 绪方刚志潮酷厚涂张力",
    "category": "cinema",
    "badge": "硬派潮酷 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st21-qtc-aoiogata-street-v45",
    "description": "[ST21 · NAI Atelier 内置 QuickTagCloud 社区串广场 · QTC15 高赞串 (22 likes)] Aoi Ogata + An Yasuri + Mx2j + Quasarcake + BM94199 + Nixeu + Liduke：二次元锐利五官配写实立体肌肉/皮革体块，野性张力拉满。",
    "prefixPrompt": "1.8::artist:aoi_ogata::, 1.3::artist:an_yasuri::, 1.1::artist:mx2j::, 0.7::artist:quasarcake::, 0.6::artist:qiandaiyiyu::, 1.2::artist:sos_adult::, 1.4::artist:bm94199 ::, 1.4::artist:nixeu::, 0.8::artist:dino_(dinoartforame), artist:wanke, artist:liduke::, year 2025, -2::green::, 1.35::lively color, graphic texture, realistic skin surface, sculpted volume::, 2::masterpiece, best quality, absurdres, very aesthetic::",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.2,
      "cfgRescale": 0.45,
      "sampler": "k_dpmpp_2m",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st22-qtc-dino-liduke-pbr-v45",
    "name": "[ST22] QTC高赞 · 方舟精二PBR体积光写实",
    "category": "cinema",
    "badge": "PBR体积光 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st22-qtc-dino-liduke-pbr-v45",
    "description": "[ST22 · NAI Atelier 内置 QuickTagCloud 社区串广场 · QTC11 高赞画风串 (26 likes)] Misaka12003-gou + Dino + Wanke + Liduke + Mirin：等权 0.7 均衡融合叠 PBR 微凹凸金属皮革质感与体积光，战术铠甲极硬核。",
    "prefixPrompt": "0.63::artist:misaka12003-gou::, 0.7::artist:dino_(dinoartforame)::, 0.7::artist:wanke::, 0.7::artist:liduke::, 0.7::artist:kishimoto_masashi::, 0.7::artist:mirin_(coene65)::, year 2025, high complexity, -2::green::, 1.3::lively color, graphic texture, realistic skin surface::, 1.5::best quality, absurdres, very aesthetic, ultra detailed, intricate details, masterpiece::, volumetric lighting, crisp metallic and leather shaders",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.35,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st23-n5pack-suzumi-bokeh-v5",
    "name": "[ST23] N5社群图包 · 透明空气感光斑清昼",
    "category": "illust",
    "badge": "N5社群包 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st18-mengshen-ciloranko-v45",
    "description": "[ST23 · NAI Atelier 内置法典 QuickTagCloud ·《nai5_community_pack.json》N5社群贡献核心串] Suzumi + Reoen + Dino + Pottsness + Ask + Ningen Mame：极具呼吸感的日系透明天光、丁达尔散景光斑与灵动发丝。",
    "prefixPrompt": "{{artist:suzumi_(ccroquette)}}, artist:reoen, artist:dino_(dinoartforame), [artist:pottsness], artist:ask_(askzy), artist:ningen_mame, year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, luminous atmospheric bokeh, clean transparent color depth, crisp hair strands, delicate facial features",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.4,
      "cfgRescale": 0.18,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st24-suozhang-hyulla-v5",
    "name": "[ST24] 所长法典V5 · 韩漫油润夜色艳情",
    "category": "erotic",
    "badge": "所长V5 · 韩漫色气",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st19-qtc-azurlane-glam-v45",
    "description": "[ST24 · NAI Atelier 内置法典 QuickTagCloud ·《suozhang_nai5.json》编纂者 NAI5 时期1号组] Hyulla + Ie + Eonsang + Momokumo + Blue GK + Ahemaru + Sos Adult + Mx2j：顶级成人韩漫的油润高光肉体、绯红微醺神态与丝滑织物褶皱。",
    "prefixPrompt": "0.95::artist:hyulla::, 0.6::artist:ie_(raarami)::, 0.65::artist:eonsang::, 0.85::artist:momokumo::, 0.9::artist:blue_gk::, 0.8::artist:ahemaru::, 0.65::artist:sos_adult::, 0.8::artist:mx2j::, -3::artist collaboration::, year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, glossy supple skin, rich dimensional shading, alluring expressive eyes",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6.2,
      "cfgRescale": 0.2,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st25-aitag-binggong-noir-v5",
    "name": "[ST25] Aitag月榜 · 冰宫暗调悬疑浓墨色气",
    "category": "erotic",
    "badge": "Aitag月榜 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "takaki-v45-gloss",
    "description": "[ST25 · NAI Atelier 内置 Aitag.win 月榜高分作品 `aitag.win/i/153403435` 原图串提取] Binggong Asylum (2.4主核) + LDZ-626 + Sos Adult + Rhasta + Maccha：戏剧性黑色电影冷暖撞色、凌厉线条与极致情欲张力。",
    "prefixPrompt": "2.1::artist:binggong_asylum::, 1.4::artist:ldz-626 ::, 0.8::artist:sos_adult::, 0.2::artist:yushe_quetzalli::, 0.6::artist:rhasta::, 0.6::artist:maccha_(mochancc)::, -3::artist collaboration::, year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, high contrast chiaroscuro, dramatic moody lighting, crisp expressive lineart",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.18,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st26-iflove-krenz-entei-v5",
    "name": "[ST26] 智库精选V5 · Krenz×Entei硬朗大透视厚涂",
    "category": "illust",
    "badge": "大透视不崩 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st22-qtc-dino-liduke-pbr-v45",
    "description": "[ST26 · NAI 神插件智库 12.15 精选 01+05 融合解剖串 (DP086/DP090)] Krenz (KK大透视结构) + Entei Ryu + Ruoganzhao + Barbarian TK + Freng：大仰角、拔刀冲锋与复杂人体几何透视稳如磐石。",
    "prefixPrompt": "1.35::artist:krenz::, 1.3::artist:entei_ryu::, 1.45::artist:ruoganzhao::, 1.2::artist:barbarian_tk::, 0.9::artist:freng::, 1.2::artist:tekito_midori::, year 2025, year 2026, masterpiece, best quality, very aesthetic, absurdres, solid anatomical perspective, dynamic sculptural planes",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.2,
      "cfgRescale": 0.18,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "native",
      "variety": false
    }
  },
  {
    "id": "st27-chalklight-editorial-v45",
    "name": "[ST27] 全网名串 · 白垩光 Chalk Light 奢华冷白主视觉 (V4.5)",
    "category": "cinema",
    "badge": "白垩光 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st27-chalklight-editorial-v45",
    "description": "[ST27 · 开源名串体系 @灵冻不冻《Comfyui-K2-Editorial 白垩光》母题光影规范转译 NAI V4.5 专版] 解构白垩光核心光学：高调白垩珍珠漫反射白场、冷白背透边缘光、克制钴蓝/绯红几何撞色与美术馆高定编辑质感，彻底告别俗艳滤镜。",
    "prefixPrompt": "0.85::artist:yoneyama_mai::, 0.75::artist:rella::, 0.7::artist:rolua::, 0.65::artist:ask_(askzy)::, 0.55::artist:loundraw::, year 2025, 2.2::chalk-white diffused studio daylight, luminous cold white rim backlight, museum editorial key visual, ultra-clean pearl-white and pale-silver tonal dominance with sharp high-contrast cobalt or crimson accent::, refractive glass and metallic micro-highlights, crisp delicate lineart, porcelain skin luminosity, masterpiece, best quality, absurdres, very aesthetic",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, warm orange tint, muddy shadows, sepia, yellow cast, cluttered messy background",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.25,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st28-chalklight-veil-v5",
    "name": "[ST28] 全网名串 · 白垩光 Chalk Light 晶丝折射高定 (V5)",
    "category": "cinema",
    "badge": "白垩光 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st27-chalklight-editorial-v45",
    "description": "[ST28 · 开源名串体系 @灵冻不冻《Comfyui-K2-Editorial 白垩光 VEIL FALL / STILL SECTION》转译 NAI V5 专版] 白垩光 V5 旗舰版：冷白透射天光穿过纤细晶丝/空气微尘，高纯度白银空间压住暗黑或宝石单色焦点，呈现未来奢华二游主视觉气场。",
    "prefixPrompt": "0.95::artist:reoen::, 0.85::artist:yoneyama_mai::, 0.75::artist:loundraw::, 0.65::artist:ask_(askzy)::, 0.55::artist:suzumi_(ccroquette)::, year 2025, year 2026, 2.0::chalk-light diffused high-key illumination, broad cold white backlight sculpting luminous edge glow, pearl-white and silver-grey atmospheric clarity contrasted by deep jewel-toned focal accents::, crystalline refraction highlights, ultra-refined hair filaments, haute couture editorial framing, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, warm yellow tint, muddy dark fog, sepia, cluttered noise",
    "params": {
      "steps": 28,
      "scale": 5.5,
      "cfgRescale": 0.18,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st30-yoshida-parchment-v45",
    "name": "[ST30] 全网名串 · 吉田明彦×Toi8 古典羊皮水彩绘卷",
    "category": "cinema",
    "badge": "古典绘卷 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st30-yoshida-parchment-v45",
    "description": "[ST30 · NAI 奇幻名串 · 吉田明彦（皇家骑士团/FF14/尼尔）× Toi8 × 天野喜孝绘卷串] 温暖羊皮纸交叉排线、淡雅水彩晕染与暗金箔点缀，最具正统日式西幻史诗编年史韵味。",
    "prefixPrompt": "1.05::artist:akihiko_yoshida::, 0.8::artist:toi8 ::, 0.5::artist:amano_yoshitaka::, 0.55::artist:krenz::, year 2025, classic JRPG fantasy tapestry illustration, delicate cross-hatching ink linework, warm parchment watercolor wash and subtle antique gold-leaf accents, rich atmospheric storytelling, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, 3d, cgi, photorealistic, neon plastic",
    "params": {
      "steps": 28,
      "scale": 5.6,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st31-kawajiri-90sova-v45",
    "name": "[ST31] 全网名串 · 90年代川尻善昭暗黑赛璐璐OVA",
    "category": "cinema",
    "badge": "90s暗黑OVA · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st31-kawajiri-90sova-v45",
    "description": "[ST31 · NAI 复古名串 · 川尻善昭（吸血鬼猎人D）× 漆原智志 × 美树本晴彦 90s OVA 胶片串] 硬朗手绘赛璐璐二分阴影、漆原智志标志性高光肉感锁骨与35mm复古动画胶片微晕影，吸血鬼与剑戟奇幻绝配。",
    "prefixPrompt": "1.0::artist:kawajiri_yoshiaki::, 0.85::artist:urushihara_satoshi::, 0.7::artist:mikimoto_haruhiko::, 1990s (style), retro dark fantasy anime OVA cel painting, hand-painted cel shading, razor-sharp ink contours, dramatic high-contrast rim highlights on skin and metal, subtle 35mm analog animation halation, masterpiece, best quality, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, worst quality, bad quality, bad anatomy, bad hands, extra digits, fewer digits, blurry, 3d, cgi, modern flat minimalist vector, chibi, loli, shota, child, text, speech bubble, subtitles, watermark, signature, 2.5::multiple views, split screen, comic, manga, panels, 4koma, border::",
    "params": {
      "steps": 28,
      "scale": 6,
      "cfgRescale": 0.25,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st32-trigger-sushio-kinetic-v45",
    "name": "[ST32] 全网名串 · 扳机社超广角狂气作画 (Sushio)",
    "category": "cinema",
    "badge": "扳机社狂气 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st32-trigger-sushio-kinetic-v45",
    "description": "[ST32 · NAI 动作名串 · Sushio × 今村亮 × 吉成曜 扳机社金田系爆发作画串] 夸张广角透视张力、凌厉粗细变化黑线与高燃电弧烟尘特效，完美释放阿托菲、泽菲拉、铁竹心的狂野战斗魂。",
    "prefixPrompt": "1.1::artist:sushio::, 0.9::artist:imamura_ryou::, 0.7::artist:yoshinari_you::, 0.5::artist:ebifurya::, year 2025, Studio Trigger key animation Sakuga style, extreme dynamic foreshortening, bold expressive ink lineart, high-impact chromatic contrast and kinetic sparks, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.22,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st33-elden-darkoil-nixeu-v5",
    "name": "[ST33] 全网名串 · 魂系暗黑古典重油画 (Nixeu×Guweiz)",
    "category": "cinema",
    "badge": "魂系重油画 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st10-takaki-oily3d-v45",
    "description": "[ST33 · 西幻名串 · Nixeu × Guweiz × Zeen Chin × WLOP 暗黑奇幻重油彩串] 艾尔登法环级神圣幽暗史诗感：厚重油画刮刀肌理、冷冽锻铁黄金雕饰光泽与深邃空气透视。",
    "prefixPrompt": "0.95::artist:nixeu::, 0.85::artist:guweiz::, 0.6::artist:zeen_chin::, 0.55::artist:wlop::, year 2025, year 2026, dark fantasy fine-art oil painting, rich impasto brushwork, solemn golden-and-slate chiaroscuro, intricate forged metal filigree and jewel luster, monumental atmospheric depth, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, flat color, cel shading, bright cartoon pastel",
    "params": {
      "steps": 28,
      "scale": 5.6,
      "cfgRescale": 0.2,
      "sampler": "k_dpmpp_2m_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st34-terasu-latex-mirror-v45",
    "name": "[ST34] 全网名串 · Terasu 液态镜面黑胶高反光",
    "category": "erotic",
    "badge": "镜面黑胶 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st34-terasu-latex-mirror-v45",
    "description": "[ST34 · NAI 材质名串 · Terasu_MC × Shimadouma × Ie × Freng 亮面皮革乳胶特化串] 专治皮衣胶衣变哑光灰布的顽疾：液态镜面高光反射、紧绷压肉勒痕与锐利金属扣细节一步拉满。",
    "prefixPrompt": "1.35::artist:terasu_mc::, 0.85::artist:shimadouma::, 0.75::artist:ie_(raarami)::, 0.55::artist:freng::, 0.5::artist:dino_(dinoartforame)::, year 2025, razor-sharp liquid-mirror specular highlights, taut glossy material tension and subtle skindentation, crisp dark lineart, rich 3d volume, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, matte dull fabric, washed out, foggy",
    "params": {
      "steps": 28,
      "scale": 6.2,
      "cfgRescale": 0.3,
      "sampler": "k_dpmpp_sde",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st35-sigea-s3-boost-v45",
    "name": "[ST35] Sigea本命零点加厚 · S3立体强主光山脉 (V4.5)",
    "category": "cinema",
    "badge": "Sigea王牌0点 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st35-sigea-s3-boost-v45",
    "description": "[ST35 · Sigea SF-03A (Vol.6/B07 最爱画风) 零垫图补偿加厚配方 · V4.5 无限版] 针对昨日发现『撤除15点style槽后原0.4低权串略显清淡』专门调校：将 Rella/Dino/Jagaimo 提升至 0.85~0.95 黄金自持区间并辅以 0.55 Liduke 撑起厚重板甲与深炭线稿。",
    "prefixPrompt": "0.85::artist:rella::, 0.95::artist:dino_(dinoartforame)::, 0.85::artist:jagaimo_(kkamja)::, 0.55::artist:liduke::, year 2025, 1.4::crisp dark charcoal lineart, semi-impasto painterly shading, rich 3d light and shadow volume, strong chiaroscuro::, dramatic directional key lighting, luminous rim lighting, volumetric light shafts, sharp oil-rich specular highlights on skin and glossy leather and forged armor, zero warm orange beach tint, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, flat color, cel shading, pastel colors, muted shadows, foggy, washed out, orange beach sunset, blank pupil-less glowing eyes",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.24,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st36-sigea-s3-boost-v5",
    "name": "[ST36] Sigea本命零点加厚 · S3立体强主光山脉 (V5)",
    "category": "cinema",
    "badge": "Sigea王牌0点 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st35-sigea-s3-boost-v45",
    "description": "[ST36 · Sigea SF-03A (Vol.6/B07 最爱画风) 零垫图补偿加厚配方 · V5 旗舰版] Sigea 王牌 SF-03A 的 V5 零点数满血版：Rella 0.80 + Dino 0.90 + Jagaimo 0.85 + Krenz 0.50，无任何参考垫图即可直出油润立体半厚涂与深邃明暗。",
    "prefixPrompt": "0.80::artist:rella::, 0.90::artist:dino_(dinoartforame)::, 0.85::artist:jagaimo_(kkamja)::, 0.50::artist:krenz::, year 2025, year 2026, 1.35::crisp dark charcoal lineart, semi-impasto painterly shading, rich 3d light and shadow volume, strong chiaroscuro::, dramatic directional lighting, luminous rim lighting, volumetric light shafts, sharp specular highlights on skin collarbones leather and armor, atmospheric aerial perspective, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, flat color, cel shading, pastel colors, muted shadows, foggy, washed out, orange beach sunset",
    "params": {
      "steps": 28,
      "scale": 5.6,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st37-sigea-s1-dusk-v45",
    "name": "[ST37] Sigea本命零点加厚 · S1暮色破云暖金光 (V4.5)",
    "category": "cinema",
    "badge": "母卡暮金0点 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st37-sigea-s1-dusk-v45",
    "description": "[ST37 · Sigea SF-01A (@pu_ren 母卡与安琳开局最爱暖金破云) 零垫图加厚版] 复刻母卡与安琳开局最惊艳的暮色破云暖金轮廓光撞击深冷青蓝暗部，Dino 1.0 锁死暖光下不融化的深色钢笔细线稿。",
    "prefixPrompt": "0.80::artist:rella::, 1.0::artist:dino_(dinoartforame)::, 0.85::artist:jagaimo_(kkamja)::, 0.50::artist:wanke::, year 2025, 1.35::warm dusk twilight lighting, dramatic golden sunbeams breaking through dark storm clouds, warm golden rim lighting against cool deep slate-blue shadows::, crisp dark pen lineart, semi-impasto painterly shading, sharp hair clumps and loose strands, glossy skin and metal highlights, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, flat color, cel shading, pastel colors, muted shadows, foggy, washed out",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.24,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st38-sigea-quinn-cyan-v5",
    "name": "[ST38] Sigea本命零点加厚 · 奎茵暗室冰青幽灵光 (V5)",
    "category": "cinema",
    "badge": "奎茵满分同源 · V5",
    "engine": "v5",
    "model": "nai-diffusion-5-full",
    "pairedFallbackId": "st03-giver-cool2d-v45",
    "description": "[ST38 · Sigea SF-Q01 / B08（操作者盛赞『全部完美得不行』奎茵110张批次）零垫图加厚版] 致敬 B08 奎茵 110 张神级批次：Dino + Rella + Guweiz + Jagaimo 营造深暗室内/遗迹中的冰青幽灵冷光、液态水银镜面与清冷迷离氛围。",
    "prefixPrompt": "0.90::artist:dino_(dinoartforame)::, 0.75::artist:rella::, 0.70::artist:guweiz::, 0.55::artist:jagaimo_(kkamja)::, year 2025, year 2026, 1.35::moody dark atmospheric interior contrast, luminous ghostly cyan-blue spectral rim glow against deep cool shadows::, crisp dark charcoal lineart, semi-impasto shading, mirror-sharp chrome and skin highlights, cinematic storytelling framing, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, extra fingers, fused fingers, extra limbs, missing limbs, blurry, out of focus, unfinished, deformed face, asymmetrical eyes, blank pupil-less eyes, xinzoruo, milkpanda, artist collaboration, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, warm orange sunset, bright flat daylight, pastel fog",
    "params": {
      "steps": 28,
      "scale": 5.6,
      "cfgRescale": 0.2,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st39-sigea-uday-clean-v45",
    "name": "[ST39] Sigea本命零点加厚 · U_DAY清朗白昼体积光 (V4.5)",
    "category": "illust",
    "badge": "清爽白昼0点 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st39-sigea-uday-clean-v45",
    "description": "[ST39 · Sigea SF-03B (Vol.6/Vol.7 清朗白昼不平涂版) 零垫图加厚配方] 保留立体三维半厚涂笔触但彻底清零黄昏橘光，适合书房、马车、花甸、集市、温泉晨光等明快清透场景。",
    "prefixPrompt": "0.95::artist:dino_(dinoartforame)::, 0.85::artist:jagaimo_(kkamja)::, 0.70::artist:freng::, 0.45::artist:rella::, year 2025, 1.35::clean neutral daytime natural lighting, crisp cool shadows, zero warm orange sunset cast, rich 3d painterly volume::, crisp dark charcoal lineart, intricate hair strand details, sharp specular highlights on skin and fabric, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, orange sunset tint, sepia, yellow cast, flat color, muddy shadows",
    "params": {
      "steps": 28,
      "scale": 5.7,
      "cfgRescale": 0.22,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  },
  {
    "id": "st40-sigea-stormpeak-epic-v45",
    "name": "[ST40] Sigea本命零点加厚 · 苍穹巨云山脉史诗 (Mocha×Rella)",
    "category": "cinema",
    "badge": "山脉雷云0点 · V4.5",
    "engine": "v45",
    "model": "nai-diffusion-4-5-full",
    "pairedFallbackId": "st40-sigea-stormpeak-epic-v45",
    "description": "[ST40 · Sigea B04/B13（泽菲拉山谷仰望雷暴龙云 & 西吉亚壮阔山脉）零垫图加厚配方] Mocha 史诗积雨云与万仞雪岭空气透视叠合 Rella 破云天光与 Dino/Jagaimo 精细角色刻画，人物与宏大西吉亚奇幻山河兼得。",
    "prefixPrompt": "0.95::artist:mocha_(cotton)::, 0.80::artist:rella::, 0.90::artist:dino_(dinoartforame)::, 0.75::artist:jagaimo_(kkamja)::, 0.50::artist:arsenixc::, year 2025, 1.4::colossal epic fantasy mountain and storm-cloud aerial perspective, dramatic volumetric godrays, crisp character focal clarity::, crisp dark charcoal lineart, semi-impasto shading, masterpiece, best quality, very aesthetic, absurdres",
    "suffixPrompt": "very aesthetic, masterpiece, no text",
    "negativePrompt": "lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, too many watermarks, negative space, blank page, bad anatomy, bad proportions, bad hands, bad feet, extra digits, fewer digits, missing fingers, extra fingers, fused fingers, extra limbs, missing limbs, deformed, disfigured, asymmetrical face, bad eyes, blank eyes, mismatched pupils, blurry, unfinished, chibi, loli, shota, child, text, speech bubble, dialogue, subtitles, watermark, signature, username, 2.5::multiple views, split screen, comic, manga, panels, 4koma, 2koma, character sheet, turnaround, border, frame::, simple background, white background, flat color, blurry character",
    "params": {
      "steps": 28,
      "scale": 5.8,
      "cfgRescale": 0.24,
      "sampler": "k_euler_ancestral",
      "scheduler": "karras",
      "variety": false
    }
  }
];

export function findStyleById(styleId, customStyles = []) {
  const all = [...(Array.isArray(customStyles) ? customStyles : []), ...BUILTIN_STYLES];
  return all.find((item) => item && item.id === styleId) || BUILTIN_STYLES[0];
}
