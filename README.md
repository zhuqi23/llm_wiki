我的主要工作是将原始文档转换成wiki，后续的查询是扩充的内容
亮点是：提取了这些解决冲突的规则，并将其交给了harness，使其在增量更新时实现了冲突感知和自动消解，并在知识图上将冲突线标红
设计了一套面向增量更新的冲突消解策略规则，并将其接入 Agent 的 harness 执行链路，使系统在新增文档时能够自动识别冲突类型并按策略消解，同时在知识图上将冲突边标红可视化。
验证：在下游rag对比“直接对原始文档做 RAG” vs “先建冲突消解后的 Wiki 再做 RAG”，评估答案的一致性（同一问题多次回答是否矛盾）和准确率。如果 Wiki 版的一致性更高，就证明了“冲突消解”这个设计对下游生成有实际价值。

llm_wiki
文本来源：java八股，agent八股，从官网获取，每个版本都是一个新的插入，
每次插入都进行一次agent，根据最后一次插入，生成/更新rag，根据知识/高频提问，生成题目

我的文档可以是代码，然后导入代码时理解逻辑，保存逻辑作为知识库，后续提问时根据提问，没有保存的逻辑也保存起来，后续询问逻辑时不用像现在的模型一样每次询问一次都要查询理解一遍代码/查看上下文，修改代码时视为冲突修改相关位置的逻辑

https://javaguide.cn/java/new-features/java8-tutorial-translate.html
https://github.com/Snailclimb/AIGuide
https://github.com/nashsu/llm_wiki
https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f

alter table AFPDEPARTMENT add AFP_ADDDATE date;
update afpdepartment a set afp_adddate = to_date((select min(afmt_yearmonth) from afpmonitor),'yyyymm');