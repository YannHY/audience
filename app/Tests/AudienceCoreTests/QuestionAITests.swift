import Testing
import Foundation
@testable import AudienceCore

struct QuestionAITests {
    private func multiple() -> Question {
        var q = Question(kind: .multiple)
        q.text = "Capitale de la France ?"
        q.answers = ["Lyon", "Paris", "Marseille"]
        q["correctIndex"] = .number(1)
        q["timeLimitSec"] = .number(45)
        q["questionImage"] = .string("data:image/png;base64,AAAA")
        return q
    }

    private func request(_ field: QuestionAIField, _ action: QuestionAIAction = .rephrase, _ question: Question? = nil,
                         instruction: String = "", title: String = "Géographie", others: [String] = []) -> QuestionAIRequest {
        QuestionAIRequest(field: field, action: action, instruction: instruction, quizTitle: title,
                          question: question ?? multiple(), number: 2, otherStatements: others)
    }

    @Test func theOriginalIsTheTextOfTheField() {
        #expect(request(.statement).original == "Capitale de la France ?")
        #expect(request(.answer(1)).original == "Paris")
        #expect(request(.answer(9)).original == "")
        #expect(request(.title).original == "Géographie")
        #expect(request(.question).original == "Capitale de la France ?\nLyon\nParis\nMarseille")
    }

    @Test func generatingNeedsARequestOrSomethingToStartFrom() {
        let empty = Question(kind: .open)
        #expect(!request(.question, .write, empty, title: "Nouveau questionnaire").canGenerate)
        #expect(request(.question, .write, empty, instruction: "Sur les volcans", title: "Nouveau questionnaire").canGenerate)
        #expect(request(.question, .write, empty, title: "Nouveau questionnaire", others: ["Une autre question"]).canGenerate)
        #expect(request(.question, .write, empty).canGenerate)
        // Rephrasing needs a text.
        #expect(!request(.statement, .rephrase, empty).canGenerate)
        #expect(request(.statement, .shorten).canGenerate)
    }

    @Test func thePromptCarriesTheContextButNeverTheImage() throws {
        let prompt = try request(.answer(0), .rephrase, others: ["Capitale de l’Italie ?"]).prompt()
        let value = try JSONDecoder().decode(JSONValue.self, from: Data(prompt.utf8))
        #expect(value["quiz_title"].string == "Géographie")
        #expect(value["other_questions"].array.map(\.string) == ["Capitale de l’Italie ?"])
        #expect(value["current_question"]["answers"].array.map(\.string) == ["Lyon", "Paris", "Marseille"])
        #expect(value["current_question"]["correct"].array.map(\.int) == [1])
        #expect(value["current_text"].string == "Lyon")
        #expect(!prompt.contains("base64"))
        #expect(request(.answer(0)).system.contains("fausse"))
        #expect(request(.answer(1)).system.contains("correcte"))
    }

    @Test func aFieldReplyGivesItsTextAlsoInsideAFenceOrASentence() throws {
        #expect(try request(.statement).text(from: #"{"text":"Quelle est la capitale de la France ?"}"#) == "Quelle est la capitale de la France ?")
        #expect(try request(.statement).text(from: "```json\n{\"text\":\"Ligne 1\\nLigne 2\"}\n```") == "Ligne 1\nLigne 2")
        #expect(try request(.answer(0)).text(from: "Voici : {\"text\":\"Lyon,\\n ville\"} !") == "Lyon, ville")
        #expect(throws: (any Error).self) { try request(.statement).text(from: "Pas de JSON") }
        #expect(throws: (any Error).self) { try request(.statement).text(from: #"{"text":"  "}"#) }
    }

    @Test func aQuestionReplyKeepsTheFormatAndSettings() throws {
        let reply = #"{"question":"Quelle ville est la **capitale** de la France ?","answers":["Paris","Lyon","Nice","Lille"],"correct":[0]}"#
        let proposal = try request(.question).proposal(from: reply)
        #expect(proposal.kind == .multiple)
        #expect(proposal.answers == ["Paris", "Lyon", "Nice", "Lille"])
        #expect(proposal["correctIndex"].int == 0)
        #expect(proposal["question"].string.contains("<strong>capitale</strong>"))
        #expect(proposal["timeLimitSec"].int == 45)
        #expect(proposal["questionImage"].string == "data:image/png;base64,AAAA")
        #expect(proposal.validationMessage == nil)
    }

    @Test func aQuestionReplyWithoutAUsableAnswerIsRefused() {
        #expect(throws: (any Error).self) { try request(.question).proposal(from: #"{"question":"Q ?","answers":["Seule"],"correct":[0]}"#) }
        #expect(throws: (any Error).self) { try request(.question).proposal(from: #"{"question":"Q ?","answers":["A","B"],"correct":[5]}"#) }
        #expect(throws: (any Error).self) { try request(.question).proposal(from: #"{"answers":["A","B"],"correct":[0]}"#) }
    }

    @Test func checkboxesRankingsClozesAndLabelsAreRead() throws {
        var box = Question(kind: .checkbox); box.text = "Q"
        let boxes = try request(.question, .write, box).proposal(from: #"{"question":"Nombres pairs ?","answers":["2","3","4"],"correct":[2,0,2]}"#)
        #expect(boxes["correctIndexes"].array.map(\.int) == [0, 2])

        let rank = Question(kind: .ranking)
        #expect(throws: (any Error).self) { try request(.question, .write, rank).proposal(from: #"{"question":"Ordre","answers":["A","A"]}"#) }

        var cloze = Question(kind: .cloze); cloze["clozeText"] = .string("Un [trou].")
        let gaps = try request(.question, .rephrase, cloze).proposal(from: #"{"question":"Complétez.","clozeText":"Le [Rhône] passe à {{Lyon, Lille}}."}"#)
        #expect(gaps["clozeText"].string == "Le [Rhône] passe à {{Lyon, Lille}}.")
        #expect(throws: (any Error).self) { try request(.question, .rephrase, cloze).proposal(from: #"{"question":"Complétez.","clozeText":"Sans trou."}"#) }

        var image = Question(kind: .labelimage)
        image["legendLabels"] = .array([.object(["id": .string("a"), "text": .string("Tête"), "x": .number(10), "y": .number(20)]),
                                        .object(["id": .string("b"), "text": .string("Queue"), "x": .number(80), "y": .number(60)])])
        let labelled = try request(.question, .rephrase, image).proposal(from: #"{"question":"Légendez.","labels":["Crâne"]}"#)
        #expect(labelled["legendLabels"].array.map { $0["text"].string } == ["Crâne", "Queue"])
        #expect(labelled["legendLabels"].array[0]["x"].double == 10)
    }
}
