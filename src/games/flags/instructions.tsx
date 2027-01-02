export default function FlagInstructions({ capitals }: { capitals: boolean }) {
  return (
    <>
      {capitals ? (
        <>
          <p>
            In Match, choose the capital of the place shown or press its number.
            In Type, enter the city and press Enter. You can leave out accents
            and punctuation.
          </p>
          <p>
            For places with multiple capitals, any listed capital counts. Review
            the cities at the end of the round. For Nauru, use Yaren, the seat
            of government.
          </p>
        </>
      ) : (
        <>
          <p>
            In Match, pick the flag for the place shown. Click a flag or press
            its number. In Type, enter the place name and press Enter.
          </p>
          <p>
            Hard mode covers lettering on US state flags. In World Match, it
            puts similar flags side by side. Hard scores are saved separately.
          </p>
        </>
      )}
      <p>
        Finish Canada’s 10 provinces or the 50 US states to unlock optional
        bonus questions. Your score and time stay the same.
      </p>
      <p>
        Skip sends the question to the end of the round and keeps your streak. A
        wrong guess ends your streak and shows the correct answer.
      </p>
      <p>
        Round options lets you set a separate delay for correct answers, wrong
        answers and skips. Click the countdown or press Enter to continue early.
        Immediate shows a brief message while you play the next question. Manual
        waits for Next.
      </p>
      <p>
        Use the {capitals ? "capital" : "flag"} set menu to switch regions or
        play without a clock. Finish to review your answers and retry missed
        questions.
      </p>
      {!capitals && (
        <p>
          We drew Oman’s flag using the{" "}
          <a
            href="https://www.mjla.gov.om/modules/decrees/download.php?file=1493#page=3"
            target="_blank"
            rel="noreferrer"
          >
            official specifications
          </a>
          . Other flags come from{" "}
          <a
            href="https://github.com/johnmorrisdotca/hata"
            target="_blank"
            rel="noreferrer"
          >
            Hata
          </a>{" "}
          and Wikimedia Commons.
        </p>
      )}
    </>
  );
}
