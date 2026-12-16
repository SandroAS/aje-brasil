use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use crate::{auth::hash_password, config::Config};

const STATES: &[(&str, &str, &str)] = &[
    ("BR", "AJE-Brasil (Nacional)", "Nacional"),
    ("AC", "Acre", "Norte"),
    ("AL", "Alagoas", "Nordeste"),
    ("AP", "Amapá", "Norte"),
    ("AM", "Amazonas", "Norte"),
    ("BA", "Bahia", "Nordeste"),
    ("CE", "Ceará", "Nordeste"),
    ("DF", "Distrito Federal", "Centro-Oeste"),
    ("ES", "Espírito Santo", "Sudeste"),
    ("GO", "Goiás", "Centro-Oeste"),
    ("MA", "Maranhão", "Nordeste"),
    ("MT", "Mato Grosso", "Centro-Oeste"),
    ("MS", "Mato Grosso do Sul", "Centro-Oeste"),
    ("MG", "Minas Gerais", "Sudeste"),
    ("PA", "Pará", "Norte"),
    ("PB", "Paraíba", "Nordeste"),
    ("PR", "Paraná", "Sul"),
    ("PE", "Pernambuco", "Nordeste"),
    ("PI", "Piauí", "Nordeste"),
    ("RJ", "Rio de Janeiro", "Sudeste"),
    ("RN", "Rio Grande do Norte", "Nordeste"),
    ("RS", "Rio Grande do Sul", "Sul"),
    ("RO", "Rondônia", "Norte"),
    ("RR", "Roraima", "Norte"),
    ("SC", "Santa Catarina", "Sul"),
    ("SP", "São Paulo", "Sudeste"),
    ("SE", "Sergipe", "Nordeste"),
    ("TO", "Tocantins", "Norte"),
];

const CATEGORIES: &[(&str, &str, &str)] = &[
    ("Bioética", "bioetica", "Vida, saúde, transplantes, reprodução assistida e fim de vida."),
    ("Família e Sucessões", "familia-e-sucessoes", "Casamento, filiação, adoção, guarda e herança."),
    ("Direito Penal e Execução", "direito-penal", "Justiça restaurativa, sistema prisional e ressocialização."),
    ("Liberdade Religiosa", "liberdade-religiosa", "Laicidade, liberdade de crença e de culto."),
    ("Direitos Humanos", "direitos-humanos", "Dignidade da pessoa humana e garantias fundamentais."),
    ("Fundamentos Espíritas", "fundamentos-espiritas", "Princípios da Doutrina Espírita aplicados ao Direito."),
];

pub async fn run(db: &PgPool, cfg: &Config) -> anyhow::Result<()> {
    for (uf, name, region) in STATES {
        sqlx::query("INSERT INTO states (uf, name, region) VALUES ($1, $2, $3) ON CONFLICT (uf) DO NOTHING")
            .bind(uf)
            .bind(name)
            .bind(region)
            .execute(db)
            .await?;
    }

    let has_cats: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM categories)").fetch_one(db).await?;
    if !has_cats {
        for (i, (name, slug, desc)) in CATEGORIES.iter().enumerate() {
            sqlx::query("INSERT INTO categories (name, slug, description, sort_order) VALUES ($1, $2, $3, $4)")
                .bind(name)
                .bind(slug)
                .bind(desc)
                .bind(i as i32)
                .execute(db)
                .await?;
        }
    }

    sqlx::query("INSERT INTO site_settings (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING")
        .bind(json!({
            "hero_title": "Direito e espiritualidade a serviço da dignidade humana",
            "hero_subtitle": "Portal da Associação Jurídico-Espírita do Brasil: notícias, representações estaduais e um acervo de orientações sobre temas jurídicos à luz da Doutrina Espírita.",
            "about": "## Quem somos\n\nA **Associação Jurídico-Espírita do Brasil (AJE-Brasil)** reúne profissionais e estudantes da área jurídica que se dedicam ao estudo do Direito à luz da Doutrina Espírita.\n\n> Edite este texto em **Painel → Institucional**.",
            "mission": "Promover o estudo, a reflexão e o diálogo entre o Direito e a Doutrina Espírita, em todos os estados do Brasil.",
            "contact_email": "",
            "instagram": "",
            "youtube": "",
            "facebook": ""
        }))
        .execute(db)
        .await?;

    // Bootstrap do SUPER_ADMIN
    let has_users: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users)").fetch_one(db).await?;
    if !has_users {
        match (&cfg.superadmin_email, &cfg.superadmin_password) {
            (Some(email), Some(pass)) => {
                let email = email.trim().to_lowercase();
                let person_id: Uuid = sqlx::query_scalar(
                    "INSERT INTO people (slug, full_name, contact_email, show_contact) VALUES ($1, $2, $3, false) RETURNING id",
                )
                .bind(format!("{}-{}", slug::slugify(&cfg.superadmin_name), &Uuid::new_v4().to_string()[..6]))
                .bind(&cfg.superadmin_name)
                .bind(&email)
                .fetch_one(db)
                .await?;
                let hash = hash_password(pass.clone()).await.map_err(|e| anyhow::anyhow!("{e}"))?;
                sqlx::query("INSERT INTO users (email, password_hash, role, person_id) VALUES ($1, $2, 'SUPER_ADMIN', $3)")
                    .bind(&email)
                    .bind(hash)
                    .bind(person_id)
                    .execute(db)
                    .await?;
                tracing::info!(%email, "SUPER_ADMIN inicial criado");
            }
            _ => tracing::warn!(
                "Nenhum usuário existe. Defina SUPERADMIN_EMAIL e SUPERADMIN_PASSWORD para criar o SUPER_ADMIN inicial."
            ),
        }
    }

    if cfg.seed_demo {
        seed_demo(db).await?;
    }
    Ok(())
}

/// Conteúdo de demonstração (pessoas e textos fictícios). Ativado com SEED_DEMO=true.
async fn seed_demo(db: &PgPool) -> anyhow::Result<()> {
    let has_posts: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM posts)").fetch_one(db).await?;
    if has_posts {
        return Ok(());
    }
    tracing::info!("Inserindo conteúdo de demonstração (SEED_DEMO=true)");

    // (nome, slug, headline, bio, uf, cargo, início, fim)
    let people: &[(&str, &str, &str, &str, &str, &str, &str, Option<&str>)] = &[
        ("Helena Duarte Vasconcelos", "helena-duarte-vasconcelos", "Advogada · Mestre em Direito Constitucional",
         "Advogada há 20 anos, com atuação em direito de família e mediação de conflitos. Coordena grupos de estudo sobre ética e Direito em casas espíritas e é palestrante em eventos jurídicos e doutrinários.",
         "BR", "Presidente Nacional", "2024-01-01", None),
        ("Ricardo Almeida Nogueira", "ricardo-almeida-nogueira", "Juiz de Direito aposentado",
         "Magistrado por 30 anos, dedicou-se à implantação de práticas de justiça restaurativa. Autor de artigos sobre execução penal e ressocialização.",
         "SP", "Representante Estadual", "2023-03-01", None),
        ("Marina Costa Ferreira", "marina-costa-ferreira", "Defensora Pública",
         "Atua na defesa de direitos humanos e no atendimento a populações vulneráveis. Integra comissões de bioética e participa de projetos de educação em direitos.",
         "MG", "Representante Estadual", "2024-06-01", None),
        ("Paulo Henrique Saldanha", "paulo-henrique-saldanha", "Promotor de Justiça",
         "Promotor com atuação na área da infância e juventude. Estudioso das relações entre Direito e espiritualidade.",
         "BA", "Representante Estadual", "2022-02-01", None),
        ("Lúcia Martins Prado", "lucia-martins-prado", "Advogada e professora universitária",
         "Professora de Direito Civil, pesquisadora em bioética e biodireito. Foi a primeira representante da AJE em seu estado.",
         "SP", "Representante Estadual", "2017-01-01", Some("2023-02-28")),
        ("Fernando Rocha Lima", "fernando-rocha-lima", "Advogado criminalista",
         "Atuação em tribunal do júri e em projetos de apoio a egressos do sistema prisional.",
         "RS", "Representante Estadual", "2025-01-01", None),
        ("Camila Nunes Bastos", "camila-nunes-bastos", "Procuradora do Estado",
         "Mestre em Direitos Humanos. Coordena o grupo de estudos jurídico-espíritas de sua cidade.",
         "PE", "Representante Estadual", "2024-03-01", None),
        ("André Luiz Teixeira", "andre-luiz-teixeira", "Advogado · Mediador judicial",
         "Mediador certificado, atua com conciliação familiar. Assumirá a representação estadual no próximo ciclo.",
         "MG", "Representante Estadual (eleito)", "2027-01-01", None),
    ];
    for (name, slug, headline, bio, uf, title, start, end) in people {
        let id: Uuid = sqlx::query_scalar(
            "INSERT INTO people (slug, full_name, headline, bio, contact_email) VALUES ($1,$2,$3,$4,$5) RETURNING id",
        )
        .bind(slug)
        .bind(name)
        .bind(headline)
        .bind(bio)
        .bind(format!("{}@exemplo.org", slug.split('-').next().unwrap_or("contato")))
        .fetch_one(db)
        .await?;
        sqlx::query("INSERT INTO mandates (person_id, state_uf, title, start_date, end_date) VALUES ($1,$2,$3,$4::date,$5::date)")
            .bind(id)
            .bind(uf)
            .bind(title)
            .bind(start)
            .bind(end)
            .execute(db)
            .await?;
    }
    sqlx::query("UPDATE states SET email = lower(uf) || '@exemplo.org', city = CASE uf WHEN 'SP' THEN 'São Paulo' WHEN 'MG' THEN 'Belo Horizonte' WHEN 'BA' THEN 'Salvador' WHEN 'RS' THEN 'Porto Alegre' WHEN 'PE' THEN 'Recife' ELSE NULL END WHERE uf IN ('SP','MG','BA','RS','PE','BR')")
        .execute(db)
        .await?;

    let posts: &[(&str, &str, &str, &str, Option<&str>, i32)] = &[
        ("Seminário nacional discute Justiça Restaurativa e o perdão", "EVENTO",
         "Encontro reunirá juristas de todo o país para debater práticas restaurativas no sistema de justiça.",
         "O seminário contará com painéis sobre **mediação**, **círculos de construção de paz** e o papel do perdão na resolução de conflitos.\n\n## Programação\n\n- Abertura institucional\n- Painel: Justiça Restaurativa na prática\n- Roda de conversa com representantes estaduais\n\nAs inscrições são gratuitas.",
         None, 2),
        ("Palestra: Bioética e o início da vida", "PALESTRA",
         "Gravação da palestra realizada no encontro estadual, com debate sobre os desafios da bioética contemporânea.",
         "Assista à palestra completa e confira os materiais de apoio indicados pelos palestrantes.",
         Some("SP"), 6),
        ("Nova representação estadual em Pernambuco", "NOTICIA",
         "A AJE passa a contar com representação ativa em Pernambuco, ampliando sua presença no Nordeste.",
         "A nova representação vai organizar grupos de estudo mensais e encontros abertos à comunidade jurídica.",
         Some("PE"), 12),
        ("Grupo de estudos sobre Direito de Família inicia novo ciclo", "COMUNICADO",
         "Encontros quinzenais, on-line e gratuitos, abertos a estudantes e profissionais do Direito.",
         "O novo ciclo abordará temas como **guarda compartilhada**, **alienação parental** e **adoção**, sempre com espaço para reflexão ética.",
         Some("MG"), 20),
    ];
    for (title, kind, excerpt, body, uf, days_ago) in posts {
        sqlx::query(
            "INSERT INTO posts (slug, title, kind, excerpt, body, state_uf, status, published_at, event_at, event_location)
             VALUES ($1,$2,$3,$4,$5,$6,'PUBLISHED', now() - make_interval(days => $7),
                     CASE WHEN $3 = 'EVENTO' THEN now() + interval '30 days' END,
                     CASE WHEN $3 = 'EVENTO' THEN 'Auditório principal · transmissão on-line' END)",
        )
        .bind(slug::slugify(title))
        .bind(title)
        .bind(kind)
        .bind(excerpt)
        .bind(body)
        .bind(uf)
        .bind(days_ago)
        .execute(db)
        .await?;
    }

    let items: &[(&str, &str, &str, &str, &str, Option<&str>, &[&str])] = &[
        ("Como o Espiritismo vê a doação de órgãos?", "PERGUNTA", "bioetica",
         "Visão geral sobre a doação de órgãos e a legislação brasileira de transplantes.",
         "A legislação brasileira disciplina a remoção de órgãos, tecidos e partes do corpo humano para fins de transplante.\n\n**Este é um conteúdo de exemplo** — substitua pelo posicionamento e pelas orientações oficiais da AJE-Brasil.",
         Some("Lei nº 9.434/1997"), &["transplante", "doação", "bioética"]),
        ("Liberdade de consciência e de crença na Constituição", "LEGISLACAO", "liberdade-religiosa",
         "O artigo 5º, inciso VI, da Constituição Federal garante a liberdade de consciência e de crença.",
         "> É inviolável a liberdade de consciência e de crença, sendo assegurado o livre exercício dos cultos religiosos e garantida, na forma da lei, a proteção aos locais de culto e a suas liturgias.\n\n**Conteúdo de exemplo** — inclua aqui comentários e orientações da AJE-Brasil.",
         Some("CF/1988, art. 5º, VI"), &["constituição", "laicidade"]),
        ("Justiça restaurativa: fundamentos e prática", "TEXTO", "direito-penal",
         "Texto introdutório sobre os princípios da justiça restaurativa e suas conexões com a ética espírita.",
         "A justiça restaurativa propõe olhar para o conflito a partir das necessidades da vítima, da responsabilização do ofensor e da participação da comunidade.\n\n**Conteúdo de exemplo.**",
         Some("Resolução CNJ nº 225/2016"), &["justiça restaurativa", "perdão"]),
        ("Cartilha: direitos da pessoa idosa", "DOCUMENTO", "direitos-humanos",
         "Material de apoio em PDF para grupos de estudo e atendimento fraterno.",
         "Anexe o arquivo PDF da cartilha pelo painel administrativo.\n\n**Conteúdo de exemplo.**",
         Some("Lei nº 10.741/2003"), &["idoso", "cartilha"]),
    ];
    for (title, kind, cat, summary, body, legal, tags) in items {
        let tags: Vec<String> = tags.iter().map(|t| t.to_string()).collect();
        sqlx::query(
            "INSERT INTO library_items (slug, title, kind, category_id, summary, body, legal_reference, tags, status, published_at)
             VALUES ($1,$2,$3,(SELECT id FROM categories WHERE slug = $4),$5,$6,$7,$8,'PUBLISHED', now())",
        )
        .bind(slug::slugify(title))
        .bind(title)
        .bind(kind)
        .bind(cat)
        .bind(summary)
        .bind(body)
        .bind(legal)
        .bind(tags)
        .execute(db)
        .await?;
    }
    Ok(())
}
