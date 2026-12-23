# =====================================================================
#  From Template to Standard: IFRS S1/S2 readiness and the financial
#  determinants of ESG disclosure among Mongolian listed companies (2025)
#
#  Reproduces every number, table and figure in the paper.
#  Files needed in the working folder:
#    ESG_ANSWERS_2025_RAW.xlsx   – MSE ESG template answers (sheet "Questions")
#    firm_financials_2025.csv    – firm-level financial data (prepared from
#                                  Finance.xlsx + bank/insurer/NBFI statements)
#  Output: tables in ./out, figures in ./figs
# =====================================================================

pkgs <- c("readxl", "dplyr", "tidyr", "ggplot2", "sandwich", "lmtest",
          "car", "glmnet", "cluster", "lme4")
new <- pkgs[!pkgs %in% rownames(installed.packages())]
if (length(new)) install.packages(new)
invisible(lapply(pkgs, library, character.only = TRUE))
dir.create("out", showWarnings = FALSE); dir.create("figs", showWarnings = FALSE)
set.seed(2025)

# ---------------------------------------------------------------------
# 1. Read and clean the ESG answers  (firm x question long table)
# ---------------------------------------------------------------------
raw <- read_excel("ESG_ANSWERS_2025_RAW.xlsx", sheet = "Questions", col_types = "text")
names(raw)[1:4] <- c("code", "group", "question", "type")
firms <- names(raw)[-(1:4)]

long <- raw |>
  pivot_longer(all_of(firms), names_to = "firm", values_to = "value") |>
  mutate(value  = trimws(ifelse(is.na(value), "", value)),
         pillar = sub("^([A-Z]+).*", "\\1", code),
         # answered = anything except blank / NA
         answered = as.integer(!value %in% c("", "NA")),
         # a bare "Y" in a quantitative question gives no number -> not answered
         answered = ifelse(type == "Quant" & toupper(value) == "Y", 0L, answered),
         # XAC E4.1 reports water cost (MNT), not water volume -> not answered
         answered = ifelse(firm == "XAC" & code == "E4.1", 0L, answered),
         # Yes = 1 only for "Y" in Yes/No questions (NA counts as not Yes)
         yes = ifelse(type == "Y/N", as.integer(toupper(value) == "Y"), NA_integer_))

# MSE codes that map to at least one IFRS S1/S2 checklist item
ifrs_codes <- c("E1.2", "E1.4", "E2.1", "E2.2", "E3.2", "E3.3", "E3.4", "E3.5",
                "MS2.1", "MS2.2", "MS3.1", "MS3.2", "MS3.3", "MS3.4", "MS3.5",
                "MS4.2", "MS4.3", "MS5.1")
long$ifrs_linked <- long$code %in% ifrs_codes
write.csv(long, "out/esg_long_clean.csv", row.names = FALSE, fileEncoding = "UTF-8")

# ---------------------------------------------------------------------
# 2. Disclosure scores
# ---------------------------------------------------------------------
pillar_scores <- long |>
  group_by(firm, pillar) |>
  summarise(ans = mean(answered), yes = mean(yes, na.rm = TRUE), .groups = "drop") |>
  mutate(yes = ifelse(is.nan(yes), NA, yes)) |>
  pivot_wider(names_from = pillar, values_from = c(ans, yes), names_glue = "{.value}_{pillar}")

scores <- long |>
  group_by(firm) |>
  summarise(answered_ratio       = mean(answered),
            yes_ratio            = mean(yes[type == "Y/N"]),
            quant_answered_ratio = mean(answered[type == "Quant"]),
            yn_answered_ratio    = mean(answered[type == "Y/N"])) |>
  left_join(pillar_scores, by = "firm")

# Question groups (heatmap, section 5.2)
groups <- long |>
  group_by(group) |>
  summarise(n_q = n_distinct(code), answered = mean(answered),
            na = 1 - mean(answered), yes = mean(yes, na.rm = TRUE)) |>
  mutate(yes = ifelse(is.nan(yes), NA, yes)) |>
  arrange(desc(answered))
print(groups, n = 20)

# Questions answered least / Yes least
q_stats <- long |> group_by(code, type) |>
  summarise(answered = mean(answered), yes = mean(yes), .groups = "drop")
print(arrange(q_stats, answered) |> head(8))
print(arrange(filter(q_stats, type == "Y/N"), yes) |> head(8))

# IFRS-linked vs other questions (section 5.3)
ifrs_cmp <- long |>
  group_by(ifrs_linked, type) |>
  summarise(n_q = n_distinct(code), answered = mean(answered),
            yes = mean(yes), .groups = "drop")
print(ifrs_cmp)
# simple test: firm-level Yes ratio, linked vs other (paired Wilcoxon)
pair <- long |> filter(type == "Y/N") |> group_by(firm, ifrs_linked) |>
  summarise(y = mean(yes), .groups = "drop") |> pivot_wider(names_from = ifrs_linked, values_from = y)
print(wilcox.test(pair$`TRUE`, pair$`FALSE`, paired = TRUE, exact = FALSE))

# ---------------------------------------------------------------------
# 3. Merge with financial data
# ---------------------------------------------------------------------
fin <- read.csv("firm_financials_2025.csv", fileEncoding = "UTF-8")
dat <- scores |> left_join(fin, by = "firm") |>
  mutate(sector = factor(sector, levels = c("Non-financial", "Bank", "Other financial")),
         yes = 100 * yes_ratio, ans = 100 * answered_ratio, qans = 100 * quant_answered_ratio)
write.csv(dat, "out/firm_level_data.csv", row.names = FALSE, fileEncoding = "UTF-8")

print(summary(dat[, c("yes", "ans", "qans")]))
print(aggregate(cbind(yes, ans, qans) ~ sector, dat, median))
print(kruskal.test(yes ~ sector, dat))

# ---------------------------------------------------------------------
# 4. Correlations (Spearman) with Benjamini–Hochberg correction
# ---------------------------------------------------------------------
fin_vars <- c("log10_assets", "log10_revenue", "ROA", "ROE", "leverage",
              "net_margin", "current_ratio")
cor_tab <- expand.grid(outcome = c("yes", "ans", "qans"), var = fin_vars,
                       stringsAsFactors = FALSE)
cor_tab[c("n", "rho", "p")] <- t(apply(cor_tab, 1, function(r) {
  ok <- complete.cases(dat[[r[1]]], dat[[r[2]]])
  ct <- suppressWarnings(cor.test(dat[[r[1]]][ok], dat[[r[2]]][ok], method = "spearman"))
  c(sum(ok), ct$estimate, ct$p.value)
}))
cor_tab$p_BH <- p.adjust(cor_tab$p, "BH")
print(cor_tab, digits = 3)

# ---------------------------------------------------------------------
# 5. Regression: score ~ size + sector  (OLS, HC3 robust SE)
# ---------------------------------------------------------------------
hc3 <- function(m) coeftest(m, vcov = vcovHC(m, type = "HC3"))
f_main <- function(y) as.formula(paste(y, "~ log10_assets + sector"))

m_yes  <- lm(f_main("yes"),  dat)
m_ans  <- lm(f_main("ans"),  dat)
m_qans <- lm(f_main("qans"), dat)
for (m in list(m_yes, m_ans, m_qans)) {
  print(hc3(m)); print(coefci(m, vcov = vcovHC(m, type = "HC3")))
  cat("R2 =", summary(m)$r.squared, " adj R2 =", summary(m)$adj.r.squared, "\n\n")
}

# sector only (does the bank effect survive size?)
print(hc3(lm(yes ~ sector, dat)))

# without the three special reports (AARD = FY2024, MDIC = half year, MIK = non-standard)
dat20 <- filter(dat, flag_exclude == 0)
print(hc3(lm(f_main("yes"), dat20)))
print(hc3(lm(f_main("ans"), dat20)))
print(hc3(lm(f_main("qans"), dat20)))

# add profitability
m_roa <- lm(yes ~ log10_assets + sector + ROA, dat)
print(hc3(m_roa))
print(hc3(lm(yes ~ log10_assets + sector + ROA, dat20)))
print(hc3(lm(yes ~ log10_assets + sector + ROA, filter(dat, firm != "QPAY"))))

# check with a binomial model on the counts of Yes out of 31 questions
dat$n_yes <- round(dat$yes_ratio * 31)
m_glm <- glm(cbind(n_yes, 31 - n_yes) ~ log10_assets + sector, family = quasibinomial, dat)
print(summary(m_glm))

# ---------------------------------------------------------------------
# 6. Model evaluation
# ---------------------------------------------------------------------
loo_rmse <- function(formula, d) {
  y <- model.response(model.frame(formula, d))
  pred <- sapply(seq_len(nrow(d)), function(i) predict(lm(formula, d[-i, ]), d[i, ]))
  sqrt(mean((y - pred)^2))
}
evaluate <- function(m, d) {
  f <- formula(m); y <- all.vars(f)[1]
  data.frame(outcome = y,
             LOO_RMSE = loo_rmse(f, d),
             LOO_RMSE_null = loo_rmse(as.formula(paste(y, "~ 1")), d),
             max_VIF = max(car::vif(m)[, 1]),
             BP_p = bptest(m)$p.value,
             Shapiro_p = shapiro.test(resid(m))$p.value,
             RESET_p = resettest(m, power = 2:3)$p.value,
             max_Cook = max(cooks.distance(m)),
             max_Cook_firm = d$firm[which.max(cooks.distance(m))])
}
eval_tab <- rbind(evaluate(m_yes, dat), evaluate(m_ans, dat), evaluate(m_qans, dat),
                  evaluate(m_roa, dat))
print(eval_tab, digits = 3)

# drop-one-firm stability of the size coefficient
drop1_size <- sapply(dat$firm, function(f) coef(lm(f_main("yes"), filter(dat, firm != f)))["log10_assets"])
print(range(drop1_size))

# ---------------------------------------------------------------------
# 7. More financial indicators (one at a time) and LASSO
# ---------------------------------------------------------------------
extra <- c("log10_revenue", "ROA", "ROE", "leverage", "net_margin", "current_ratio",
           "asset_growth", "equity_ratio", "ROA_prev", "revenue_growth",
           "capital_intensity", "cash_ratio_assets", "ocf_assets", "debt_assets",
           "capex_assets", "dividend_payout", "staff_cost_revenue", "interest_coverage")
one_by_one <- do.call(rbind, lapply(c("yes", "ans", "qans"), function(y) {
  do.call(rbind, lapply(extra, function(v) {
    d <- dat[complete.cases(dat[, c(y, v)]), ]
    # non-financial-only indicators: sector term reduced automatically
    base <- if (length(unique(d$sector)) > 1) paste(y, "~ log10_assets + sector") else paste(y, "~ log10_assets")
    m  <- lm(as.formula(paste(base, "+", v)), d)
    ct <- hc3(m)
    data.frame(outcome = y, indicator = v, n = nrow(d), coef = ct[v, 1], p_HC3 = ct[v, 4])
  }))
}))
one_by_one <- one_by_one |> group_by(outcome) |> mutate(p_BH = p.adjust(p_HC3, "BH")) |> ungroup()
print(arrange(one_by_one, p_BH) |> head(10))

# cash/assets robustness: without QPAY and TTL
print(hc3(lm(yes ~ log10_assets + cash_ratio_assets,
             filter(dat, !firm %in% c("QPAY", "TTL"), !is.na(cash_ratio_assets)))))

# LASSO on the indicators that exist for (almost) all 23 firms.
# (Revenue, cash-flow and liquidity ratios exist only for the 14 non-financial
#  firms, so they are tested one at a time above, not in the LASSO.)
lasso_vars <- c("log10_assets", "ROA", "ROE", "leverage", "asset_growth", "ROA_prev")
Xl <- as.data.frame(lapply(dat[, lasso_vars], function(x) ifelse(is.na(x), median(x, na.rm = TRUE), x)))
Xl$bank <- as.integer(dat$sector == "Bank"); Xl$other_fin <- as.integer(dat$sector == "Other financial")
Xl <- scale(as.matrix(Xl))                     # standardised -> coefficients comparable
for (y in c("yes", "ans", "qans")) {
  cv <- cv.glmnet(Xl, dat[[y]], alpha = 1, nfolds = nrow(dat), grouped = FALSE)   # leave-one-out
  b <- coef(cv, s = "lambda.min"); b <- b[b[, 1] != 0, , drop = FALSE]
  cat("\nLASSO for", y, "| LOO RMSE =", round(sqrt(min(cv$cvm)), 2),
      "| null =", round(sqrt(cv$cvm[1]), 2), "\n"); print(round(b, 2))
}

# ---------------------------------------------------------------------
# 7b. Question-level mixed logistic models (firm x question, glmer)
#     random intercepts for firm and question; OR = odds ratio
# ---------------------------------------------------------------------
dq <- long |>
  left_join(dat[, c("firm", "log10_assets", "sector", "flag_exclude")], by = "firm") |>
  mutate(size_c = log10_assets - mean(dat$log10_assets))      # centred log10 assets
ctl <- glmerControl(optimizer = "bobyqa", optCtrl = list(maxfun = 2e5))
or_tab <- function(m) {
  s <- summary(m)$coefficients; ci <- confint(m, method = "Wald", parm = "beta_")
  round(cbind(OR = exp(s[, 1]), lo = exp(ci[, 1]), hi = exp(ci[, 2]), p = s[, 4]), 3)
}
icc <- function(m) { v <- as.data.frame(VarCorr(m)); setNames(round(v$vcov / (sum(v$vcov) + pi^2 / 3), 3), v$grp) }

yn <- filter(dq, type == "Y/N")                       # 713 obs: 31 questions x 23 firms
g_yes0 <- glmer(yes ~ 1 + (1 | firm) + (1 | code), yn, binomial, control = ctl)
g_yes  <- glmer(yes ~ size_c + sector + (1 | firm) + (1 | code), yn, binomial, control = ctl)
g_yesS <- glmer(yes ~ sector + (1 | firm) + (1 | code), yn, binomial, control = ctl)   # without size
print(or_tab(g_yes)); print(or_tab(g_yesS))
print(icc(g_yes0)); print(icc(g_yes)); print(anova(g_yes0, g_yes))
print(or_tab(update(g_yes, data = filter(yn, flag_exclude == 0)))["size_c", ])          # n = 20 firms
# predicted probability of "Yes" for a typical question: MNT 44bn vs 6.3trn non-financial firm
nd <- data.frame(size_c = log10(c(44e9, 6.3e12)) - mean(dat$log10_assets), sector = "Non-financial")
print(round(predict(g_yes, nd, re.form = NA, type = "response"), 3))

g_ans0 <- glmer(answered ~ 1 + (1 | firm) + (1 | code), dq, binomial, control = ctl)      # 1,633 obs
g_ans  <- glmer(answered ~ size_c + sector + (1 | firm) + (1 | code), dq, binomial, control = ctl)
print(or_tab(g_ans)); print(icc(g_ans0)); print(icc(g_ans)); print(anova(g_ans0, g_ans))
qn <- filter(dq, type == "Quant")                                                         # 920 obs
g_q0 <- glmer(answered ~ 1 + (1 | firm) + (1 | code), qn, binomial, control = ctl)
g_q  <- glmer(answered ~ size_c + sector + (1 | firm) + (1 | code), qn, binomial, control = ctl)
print(or_tab(g_q)); print(icc(g_q0)); print(icc(g_q)); print(anova(g_q0, g_q))

# ---------------------------------------------------------------------
# 8. Clusters: k-means on the 8 pillar scores
# ---------------------------------------------------------------------
cl_vars <- c("ans_MS", "ans_E", "ans_S", "ans_G", "yes_MS", "yes_E", "yes_S", "yes_G")
Z <- as.matrix(dat[, cl_vars])
sil <- sapply(2:6, function(k) {
  km <- kmeans(Z, k, nstart = 50); mean(silhouette(km$cluster, dist(Z))[, 3])
})
print(data.frame(k = 2:6, silhouette = round(sil, 3)))

km3 <- kmeans(Z, 3, nstart = 50)
rank3 <- rank(-tapply(dat$yes, km3$cluster, mean))       # 1 = leaders, 3 = weak
dat$cluster3 <- factor(c("Leaders", "Middle", "Weak")[rank3[km3$cluster]],
                       levels = c("Leaders", "Middle", "Weak"))
km2 <- kmeans(Z, 2, nstart = 50)
dat$cluster2 <- ifelse(km2$cluster == which.max(tapply(dat$yes, km2$cluster, mean)), "A (high Yes)", "B (low Yes)")

print(table(dat$cluster3, dat$sector))
print(split(dat$firm, dat$cluster3))
print(dat |> group_by(cluster3) |>
        summarise(n = n(), median_assets_bn = median(total_assets_bn),
                  across(all_of(cl_vars), ~ round(100 * mean(.x), 1))))
print(kruskal.test(total_assets_bn ~ cluster3, dat))
print(wilcox.test(total_assets_bn ~ cluster2, dat, exact = FALSE))
print(wilcox.test(ROA ~ cluster2, dat, exact = FALSE))
print(fisher.test(table(dat$cluster2, dat$sector)))

# ---------------------------------------------------------------------
# 9. Figures (simple ggplot2 versions of the paper figures)
# ---------------------------------------------------------------------
pal_sector <- c("Bank" = "#2a78d6", "Other financial" = "#1baf7a", "Non-financial" = "#eb6834")
theme_paper <- theme_minimal(base_size = 10) +
  theme(panel.grid.minor = element_blank(), panel.grid.major = element_line(colour = "#e6e5e0"),
        plot.title = element_text(face = "bold"), legend.position = "top",
        legend.title = element_blank(), plot.title.position = "plot")

# Figure 1 – MSE template vs IFRS S1/S2 checklist (59 items)
ifrs_tab <- data.frame(
  section = rep(c("A General requirements", "B Governance", "C Risks & opportunities",
                  "D Response & plans", "E Financial effects", "F Resilience & scenarios",
                  "G Risk management", "H Metrics – general", "I Climate metrics", "J Targets"), 3),
  rating = rep(c("Yes", "Partial", "Not identified"), each = 10),
  n = c(1, 1, 0, 0, 0, 0, 0, 0, 1, 0,
        5, 3, 1, 2, 2, 1, 1, 3, 4, 2,
        5, 4, 3, 4, 2, 1, 2, 0, 7, 4))
ifrs_tab$section <- factor(ifrs_tab$section, levels = rev(unique(ifrs_tab$section)))
ifrs_tab$rating  <- factor(ifrs_tab$rating, levels = c("Not identified", "Partial", "Yes"))
g1 <- ggplot(ifrs_tab, aes(n, section, fill = rating)) + geom_col(width = .65) +
  scale_fill_manual(values = c("Yes" = "#1baf7a", "Partial" = "#eda100", "Not identified" = "#cfcdc6"),
                    breaks = c("Yes", "Partial", "Not identified")) +
  labs(title = "MSE ESG template coverage of IFRS S1/S2 checklist items",
       x = "Number of checklist items", y = NULL) + theme_paper
ggsave("figs/F1_ifrs_coverage.png", g1, width = 6.5, height = 3.8, dpi = 300, bg = "white")

# Figure 2 – company scores
d2 <- dat |> arrange(sector, yes) |> mutate(firm = factor(firm, levels = firm))
g2 <- ggplot(d2, aes(y = firm)) +
  geom_segment(aes(x = ans, xend = yes, yend = firm), colour = "#e6e5e0", linewidth = 1.2) +
  geom_point(aes(x = ans), shape = 21, fill = "white", colour = "#52514e", size = 2.3) +
  geom_point(aes(x = yes, colour = sector), size = 2.6) +
  scale_colour_manual(values = pal_sector) +
  labs(title = "Answered ratio (open circle) and Yes ratio (colour) by company",
       x = "Per cent", y = NULL) + theme_paper
ggsave("figs/F2_company_scores.png", g2, width = 6.5, height = 5.5, dpi = 300, bg = "white")

# Figure 3 – question-group heatmap
d3 <- groups |> mutate(group = factor(group, levels = rev(group))) |>
  select(group, Answered = answered, Yes = yes, NA_ = na) |>
  pivot_longer(-group, names_to = "measure", values_to = "v") |>
  mutate(measure = factor(sub("NA_", "NA", measure), levels = c("Answered", "Yes", "NA")),
         fillv = ifelse(measure == "NA", -v, v))
g3 <- ggplot(d3, aes(measure, group, fill = fillv)) +
  geom_tile(colour = "white", linewidth = 1) +
  geom_text(aes(label = ifelse(is.na(v), "", paste0(round(100 * v), "%"))), size = 3) +
  scale_fill_gradient2(low = "#eb6834", mid = "#f4f3ef", high = "#2a78d6", midpoint = 0,
                       na.value = "white", guide = "none") +
  scale_x_discrete(position = "top") +
  labs(title = "Disclosure by question group (23 companies)", x = NULL, y = NULL) + theme_paper +
  theme(panel.grid = element_blank())
ggsave("figs/F3_group_heatmap.png", g3, width = 6, height = 5.6, dpi = 300, bg = "white")

# Figure 4 – IFRS-linked vs other questions
d4 <- rbind(
  long |> filter(type == "Y/N") |> group_by(ifrs_linked) |> summarise(v = mean(answered)) |> mutate(m = "Y/N: answered"),
  long |> filter(type == "Y/N") |> group_by(ifrs_linked) |> summarise(v = mean(yes)) |> mutate(m = "Y/N: Yes"),
  long |> filter(type == "Quant") |> group_by(ifrs_linked) |> summarise(v = mean(answered)) |> mutate(m = "Quant: answered")) |>
  mutate(m = factor(m, levels = unique(m)), grp = ifelse(ifrs_linked, "IFRS-linked", "Other"))
g4 <- ggplot(d4, aes(m, 100 * v, fill = grp)) +
  geom_col(position = position_dodge(.75), width = .7) +
  geom_text(aes(label = paste0(round(100 * v), "%")), position = position_dodge(.75), vjust = -.4, size = 3) +
  scale_fill_manual(values = c("IFRS-linked" = "#6250d6", "Other" = "#bdb9ae")) +
  labs(title = "IFRS-linked questions vs other questions", x = NULL, y = "Per cent") +
  ylim(0, 108) + theme_paper
ggsave("figs/F4_ifrs_vs_other.png", g4, width = 6, height = 3.4, dpi = 300, bg = "white")

# Figure 5 – Yes ratio vs size
g5 <- ggplot(dat, aes(total_assets_bn, yes)) +
  geom_smooth(method = "lm", formula = y ~ x, colour = "#52514e", fill = "#e6e5e0") +
  geom_point(aes(colour = sector), size = 2.8) +
  geom_text(aes(label = firm), size = 2.4, nudge_y = 1.6, colour = "#52514e") +
  scale_x_log10() + scale_colour_manual(values = pal_sector) +
  labs(title = "Yes ratio and company size", x = "Total assets, MNT billion (log scale)",
       y = "Yes ratio, %") + theme_paper
ggsave("figs/F5_yes_vs_size.png", g5, width = 6, height = 4.2, dpi = 300, bg = "white")

# Figure 6 – cluster profiles
d6 <- dat |> group_by(cluster3) |>
  summarise(Management = mean(yes_MS), Environment = mean(yes_E),
            Social = mean(yes_S), Governance = mean(yes_G)) |>
  pivot_longer(-cluster3)
d6$name <- factor(d6$name, levels = c("Management", "Environment", "Social", "Governance"))
g6 <- ggplot(d6, aes(name, 100 * value, fill = cluster3)) +
  geom_col(position = position_dodge(.8), width = .75) +
  scale_fill_manual(values = c("Leaders" = "#2a78d6", "Middle" = "#eda100", "Weak" = "#eb6834")) +
  labs(title = "Three disclosure groups (k-means, k = 3)", x = NULL, y = "Yes ratio, %") + theme_paper
ggsave("figs/F6_clusters.png", g6, width = 6, height = 3.4, dpi = 300, bg = "white")

cat("\nDone. Tables in ./out, figures in ./figs\n")
