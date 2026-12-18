"""A dated, free equity research feature. All pricing examples are hypothetical."""
import pandas as pd

PATH = "articles/choosing-stocks-when-ai-gets-cheaper/"
DATE = pd.Timestamp("2026-12-18")
TITLE = "How to pick stocks when AI gets cheaper"
DEK = ("If every company can buy the same intelligence, who keeps the savings? "
       "Eaton, Hydro One and a five-year test for the price of an AI stock.")
SOURCES = (
    ("Eaton, third-quarter 2026 analyst presentation, slides 3 and 9. Electrical Sector and Electrical Americas.",
     "https://www.eaton.com/content/dam/eaton/company/investor-relations/quarterly-earnings/filings/2026/q3/q3-2026-analyst-presentation.pdf"),
    ("Hydro One Limited, third-quarter 2026 results. Earnings, operating statistics and management discussion.",
     "https://www.hydroone.com/investorrelations/Reports/Hydro%20One%20Limited%203Q26%20Results.pdf"),
)


def build(arts):
    h = arts.h(PATH.count("/"))
    body = f"""
<div class="prose">
<p>Suppose an AI system cuts the cost of handling an order from $10 to $2. Which stock just became more valuable?</p>
<p>It could be the software company. It could be the distributor that handles a million orders a year. Or the distributor could cut its prices by $8 to keep a customer, in which case the customer got the whole saving. The technology worked in all three cases.</p>
<p>That is the problem with trying to pick the winners of AI by listing the businesses that use it. <strong>Follow one dollar of savings until you can say who gets to keep it.</strong> Then ask how much of that dollar is already in the share price.</p>

<h2 class="h2">What would a competitor still have to buy?</h2>
<p>We keep moving the line that separates what machines do from what people do. Routine tasks came first. Creativity, reasoning and judgment were supposed to be safer. An investor can make the same mistake by assuming that a company with better software today will always have better software.</p>
<p>Imagine the end of 2031. Two distributors have equally capable purchasing agents. Both identify the part that stopped a factory line. One can display a catalogue. The other has the part in a depot an hour away, an agreement with its manufacturer and a technician who can fit it before the night shift. Which one gets the urgent order?</p>
<p>Now try to break that argument. The depot ties up cash in slow-moving parts. The manufacturer could sell directly. Smarter maintenance software could give the factory a month's warning, eliminating the rush fee. An asset is valuable only if the profit it protects justifies the money tied up in it.</p>

<h2 class="h2">Two companies on the same power line</h2>
<p>An investor interested in data centres could start with the company selling electrical equipment or the utility moving power across the grid. Their earnings respond to very different things. Consider the quarter ended September 30, 2026.</p>
<p><strong>Eaton (NYSE: ETN).</strong> Eaton reported that data centre revenue across its Electrical Sector grew about 65% from a year earlier. A separate disclosure gives us a useful check on the economics. In Electrical Americas, which also serves other markets, sales rose from US$3.410 billion to US$4.172 billion. Operating profit rose from US$1.034 billion to US$1.243 billion.</p>
<p>That works out to roughly 22% more sales and 20% more operating profit. The segment kept 29.8 cents of operating profit per sales dollar, down from 30.3 cents a year earlier. Yet its margin improved by 2.3 percentage points from the previous quarter. The comparison period changes the story. Neither figure tells us the margin on data centres alone.</p>
<p><strong>What to check next.</strong> As new capacity fills, does operating profit grow faster than sales? Compare cash from operations with capital spending and the amount of cash tied up in inventory. If expansion absorbs most of the extra cash year after year, an impressive order book is doing less for shareholders than it first appears.</p>
<p><strong><a href="{h('stocks/h-to/')}">Hydro One (TSX: H)</a>.</strong> Average monthly Ontario peak demand, measured over 60 minutes, rose 2.8% year over year. Basic earnings per share slipped from C$0.70 to C$0.69. Higher operating, depreciation, asset removal and interest costs weighed on the quarter. Approved rates and demand helped offset them. Over nine months, basic earnings actually rose from C$1.84 to C$1.96 per share.</p>
<p>Those are Ontario-wide demand figures. They do not isolate AI. A regulated utility can be essential to a growing industry without receiving that industry's profit margins. The timing of rate decisions, the cost of borrowing and how much new equity is needed all matter to an existing shareholder.</p>
<p><strong>What to check next.</strong> Follow a proposed project through approval, construction and the point when it begins earning a return. Compare interest expense, diluted share count and earnings per share over the same period. An expanding grid and a growing claim on profits for each share are two separate outcomes.</p>
</div>

<section class="card prose">
<h2 class="h2">The $120 stock that barely moved</h2>
<p>Take a fictional company earning $4 per share. The stock costs $120, or 30 times earnings. Earnings per share grow 10% annually for five years, reaching about $6.44. What might someone pay for those earnings in 2031?</p>
<ul>
<li><strong>At 15 times earnings</strong> the share is worth $96.63. The annualized price return is about minus 4.2%.</li>
<li><strong>At 20 times</strong> it is worth $128.84, a gain of just 1.4% a year.</li>
<li><strong>At 30 times</strong> it is worth $193.26, a gain of 10% a year.</li>
</ul>
<p>The business delivered exactly the same earnings in each case. All that changed was the price another investor would pay for a dollar of profit. These are illustrative price returns using unrounded earnings, before dividends, taxes, fees and currency movements. Neither company's share price is used here.</p>
<p><strong>Run it backwards.</strong> Suppose the test is an 8% annual price return and the eventual buyer pays 20 times earnings. The $120 share has to reach $176.32 in five years. Divide by 20 and the business needs about $8.82 in earnings per share. Starting at $4, that requires annual earnings growth of 17.1%.</p>
<p>If the evidence supports only 10% growth, the same assumptions imply a starting price near $87.69. That is the price at which $128.84 five years from now would deliver the hypothetical 8% annual return. Change the assumptions and the result changes with them.</p>
</section>

<div class="prose">
<h2 class="h2">A stock-selection exercise for the next earnings report</h2>
<p>Start with a company from the <a href="{h('stocks/')}">stock list</a>. Put the latest annual report beside the latest quarter. Before looking at the trading signal, write five short answers.</p>
<ol>
<li><strong>Who pays?</strong> Name a customer and the purchase they would still make if their own AI were excellent. If automation cuts wages or working hours, could they still afford it?</li>
<li><strong>What is scarce?</strong> Identify a supply agreement, physical asset, distribution relationship or permission to use data. Write down the cheapest way a rival could get around it.</li>
<li><strong>Where is the financial evidence?</strong> Compare sales, operating margin, cash from operations less capital spending, and diluted shares over several years. For a utility, separate spending on expansion from the cost of maintaining the existing network and examine how it is financed.</li>
<li><strong>What does the price require?</strong> For a profitable company, divide today's price by sustainable earnings per share. Try a lower ending multiple as well as an unchanged one. If earnings are negative or unusually high for the cycle, this particular shortcut can mislead.</li>
<li><strong>What would change the conclusion?</strong> Pick a measurable failure before results arrive. For the distributor, that might be two years of rising inventory per sales dollar while the premium for urgent orders disappears.</li>
</ol>
<p>There is one more portfolio question. A chip designer, a cooling supplier and an electrical contractor can all depend on the same handful of customers building the same facilities. Three different tickers can still amount to one bet on capital spending.</p>
<p>Be The Puck's trading rules answer questions about price behaviour. They cannot establish what a factory will earn on its next expansion. A useful research note ends with a sentence you can check later. For our fictional stock, it reads, “At $120 I need 17.1% annual earnings growth if the multiple falls to 20. I can explain 10%. The other seven points are still missing.”</p>
<p>That is a perfectly good reason to leave a promising business on a watchlist.</p>
</div>"""
    related = arts.related(PATH.count("/"), {"articles/one-stock-too-many/", "articles/what-has-an-edge/", "articles/cash-or-invested/"})
    arts.shell(PATH, "stocks", TITLE, DEK, body, sources=SOURCES, date=DATE,
               free=True, related=related)
